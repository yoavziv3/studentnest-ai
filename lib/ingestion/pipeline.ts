import { linkReasonHe, messageLogHe } from "./labels";
import { prisma } from "@/lib/db";
import { weekdayConflict } from "@/lib/ingestion/weekday";
import { analyzeMessage, canAnalyze, type AnalyzeResult } from "@/lib/ai/analyze";
import { AnalysisOutputSchema, ExtractionSchema, type Extraction } from "@/lib/ai/schema";
import { isForwardTransition, PRE_CONTACT_STATUSES, STATUS_LABELS_HE, TERMINAL_STATUSES, VIEWING_STATUSES, type CandidateStatus } from "@/lib/crm/status";
import { candidateHref, PROPOSAL_NOTICE_HE } from "@/lib/crm/notifications";
import { closeOutdatedProposals, changeStatus, createTask, logAudit, notify, type ProposalPayload } from "@/lib/crm/service";
import { fmtMoney, readableDates } from "@/lib/utils";
import { normalizeEmail, normalizePhone } from "@/lib/crm/phone";
import { providerForConnection, type IMessageProvider, type ProviderMessage } from "@/lib/integrations";
import { coerceExtraction } from "@/lib/integrations/push";

export interface IngestionSummary {
  /** Null when an agent report carried nothing and was not recorded as a run. */
  runId: string | null;
  provider: string;
  mode: "live" | "mock";
  inputCount: number;
  outputCount: number;
  skippedCount: number;
  failures: { externalId: string; error: string }[];
  latencyMs: number;
  health: { ok: boolean; state: string; note?: string };
  log: LogEntry[];
}
export interface LogEntry { t: string; step: string; detail: string; messageId?: string }

const AUTO_APPLY_MIN_CONFIDENCE = 0.75;
/**
 * Walking away is the student's decision and always waits for their approval. A signature follows the conversation
 * like every other forward move, but only on the landlord's explicit word that the contract was signed.
 */
const STUDENT_DECISION_STATUSES: CandidateStatus[] = ["REJECTED"];

/**
 * Cursor storage encoding. The D1 driver adapter infers column types from values, so a bare ISO
 * timestamp inside a String column would be read back as a DateTime and fail validation.
 */
export const encodeCursor = (c: string | null | undefined) => (c ? `cursor:${c}` : null);
export const decodeCursor = (c: string | null | undefined) => (c ? c.replace(/^cursor:/, "") : null);

/**
 * Deterministic conversation -> candidate linking. Never guesses:
 * 1. explicit allowlist mapping chosen by the user
 * 2. exactly one landlord contact with the same E.164 phone / e-mail among the user's candidates
 * otherwise -> unlinked + needsReview.
 */
async function linkCandidate(userId: string, msg: ProviderMessage, explicitCandidateId: string | null): Promise<{ candidateId: string | null; reason: string }> {
  if (explicitCandidateId) {
    const ok = await prisma.candidate.findFirst({ where: { id: explicitCandidateId, userId } });
    if (ok) return { candidateId: ok.id, reason: "explicit allowlist mapping" };
  }
  const phone = normalizePhone(msg.counterpartPhone);
  const email = normalizeEmail(msg.counterpartEmail);
  if (!phone && !email) return { candidateId: null, reason: "no phone/email on conversation" };
  const contacts = await prisma.landlordContact.findMany({
    where: { candidate: { userId, archivedAt: null }, OR: [phone ? { phoneE164: phone } : {}, email ? { email } : {}].filter((o) => Object.keys(o).length) },
    select: { candidateId: true },
  });
  const ids = [...new Set(contacts.map((c) => c.candidateId))];
  if (ids.length === 1) return { candidateId: ids[0], reason: `matched contact ${phone ?? email}` };
  if (ids.length > 1) return { candidateId: null, reason: `ambiguous: ${ids.length} candidates share ${phone ?? email}` };
  return { candidateId: null, reason: `no contact matches ${phone ?? email}` };
}

export async function runIngestion(opts: {
  userId: string;
  connectionId: string;
  trigger: "manual" | "scheduled" | "demo" | "test" | "push";
  /** Override the provider (used by the demo harness to point at a specific fixture file). */
  provider?: IMessageProvider;
  /** Ignore the stored cursor (replay everything the provider returns). */
  ignoreCursor?: boolean;
}): Promise<IngestionSummary> {
  const t0 = Date.now();
  const log: LogEntry[] = [];
  const push = (step: string, detail: string, messageId?: string) => log.push({ t: new Date().toISOString(), step, detail, messageId });

  const conn = await prisma.connection.findFirst({ where: { id: opts.connectionId, userId: opts.userId }, include: { allowlist: { where: { enabled: true } } } });
  if (!conn) throw new Error("connection not found");

  let provider = opts.provider ?? null;
  if (!provider) {
    const r = await providerForConnection(conn.id);
    if (!r.provider) {
      await prisma.connection.update({ where: { id: conn.id }, data: { state: "needs_setup", lastError: r.reason } });
      throw new Error(r.reason ?? "provider unavailable");
    }
    provider = r.provider;
  }
  const openRun = () => prisma.ingestionRun.create({ data: { userId: opts.userId, provider: conn.provider, trigger: opts.trigger, mode: provider.mode === "live" ? "live" : "mock", startedAt: new Date(t0) } });
  // An agent reports on a timer, and most of its reports carry nothing new. Such a report still refreshes
  // the connection (health, last sync) below, but it gets a run record only once there is something to record:
  // thousands of empty rows pushed every real run out of the log on the Settings page.
  let run = opts.trigger === "push" ? null : await openRun();
  push("start", `provider=${conn.provider} mode=${provider.mode} trigger=${opts.trigger} allowlisted=${conn.allowlist.length}`);

  const allowedIds = conn.allowlist.map((a) => a.externalChatId);
  const fetched = await provider.fetchNew({ since: opts.ignoreCursor ? null : decodeCursor(conn.lastSyncCursor), allowedChatIds: allowedIds });
  push("fetch", `received ${fetched.messages.length} messages; health=${fetched.health.state}${fetched.health.note ? ` (${fetched.health.note})` : ""}`);
  const idleLogLength = log.length;
  if (!run && fetched.messages.length > 0) run = await openRun();

  const failures: { externalId: string; error: string }[] = [];
  let outputCount = 0;
  let skipped = 0;
  const source = provider.kind === "whatsapp" ? "whatsapp" : "email";

  for (const m of fetched.messages) {
    try {
      // 1. Idempotency on (account, provider, external message id)
      const dup = await prisma.message.findUnique({ where: { userId_provider_externalId: { userId: opts.userId, provider: conn.provider, externalId: m.externalId } } });
      if (dup) {
        skipped++;
        push("dedupe", `skipped duplicate ${m.externalId}`, m.externalId);
        continue;
      }
      // 2. Conversation + linking
      const allow = conn.allowlist.find((a) => a.externalChatId === m.externalChatId);
      let convo = await prisma.conversation.findUnique({ where: { userId_provider_externalChatId: { userId: opts.userId, provider: conn.provider, externalChatId: m.externalChatId } } });
      if (!convo) {
        const link = await linkCandidate(opts.userId, m, allow?.candidateId ?? null);
        convo = await prisma.conversation.create({
          data: {
            userId: opts.userId,
            provider: conn.provider,
            externalChatId: m.externalChatId,
            title: m.chatTitle,
            counterpartPhone: normalizePhone(m.counterpartPhone),
            counterpartEmail: normalizeEmail(m.counterpartEmail),
            candidateId: link.candidateId,
            needsReview: !link.candidateId,
          },
        });
        push("link", `conversation ${m.externalChatId} -> ${link.candidateId ?? "UNLINKED"} (${link.reason})`, m.externalId);
        if (!link.candidateId) await notify(opts.userId, "שיחה לא משויכת דורשת בדיקה", `${m.chatTitle}: ${linkReasonHe(link.reason)}`, "/settings#review");
      }
      // A closed card (signed, rejected, unavailable) is done: whatever is written in that chat afterwards has nothing
      // to do with the apartment, so it is neither stored nor sent to the model. Moving the card back to an open
      // stage by hand resumes reading from the next message.
      if (convo.candidateId) {
        const closed = await prisma.candidate.findUnique({ where: { id: convo.candidateId }, select: { status: true } });
        if (closed && TERMINAL_STATUSES.includes(closed.status as CandidateStatus)) {
          skipped++;
          push("skip", `dropped ${m.externalId} (card is ${closed.status}: not stored, not analyzed)`, m.externalId);
          continue;
        }
      }
      // 3. Persist message
      const stored = await prisma.message.create({
        data: { conversationId: convo.id, userId: opts.userId, provider: conn.provider, externalId: m.externalId, direction: m.direction, senderLabel: m.senderLabel, body: m.subject ? `${m.subject}\n\n${m.body}` : m.body, sentAt: new Date(m.sentAt), ingestionRunId: run?.id },
      });
      if (convo.candidateId) await logAudit(convo.candidateId, "system", "message", messageLogHe(m.direction, source, m.senderLabel), { messageId: stored.id, externalId: m.externalId });
      const author: "student" | "landlord" = m.direction === "inbound" ? "landlord" : "student";
      if (author === "student" && convo.candidateId) {
        // Deterministic rule: the student wrote to the landlord → the candidate is at least CONTACTED.
        const cand = await prisma.candidate.findUnique({ where: { id: convo.candidateId }, select: { status: true } });
        if (cand && PRE_CONTACT_STATUSES.includes(cand.status as CandidateStatus)) {
          await changeStatus({ userId: opts.userId, candidateId: convo.candidateId, to: "CONTACTED", actor: "system", reason: "נשלחה הודעה לבעל הדירה", evidenceMessageId: stored.id });
          push("auto-apply", `status ${cand.status} -> CONTACTED (outbound message)`, m.externalId);
        }
      }
      // 4. AI / MOCK analysis
      const candidate = convo.candidateId
        ? await prisma.candidate.findUnique({ where: { id: convo.candidateId }, include: { apartment: true, contacts: true } })
        : null;
      const upstream = coerceExtraction(m.extraction);
      // The student's own messages are read for one thing only: a viewing they proposed, confirmed or cancelled.
      // That needs a linked card and an analyzer for the message; otherwise the message is just stored.
      if (author === "student" && (!candidate || (!upstream && !canAnalyze(m.externalId)))) {
        push("store", `stored outbound ${m.externalId} (not analyzed)`, m.externalId);
        outputCount++;
        continue;
      }
      const history = await prisma.message.findMany({ where: { conversationId: convo.id, id: { not: stored.id } }, orderBy: { sentAt: "desc" }, take: 6 });
      const external = upstream ? ExtractionSchema.safeParse(upstream) : null;
      if (external && !external.success) push("analyze", `extraction from ${m.extractedBy ?? "upstream"} failed validation; falling back to the site analyzer`, m.externalId);
      const analysis: AnalyzeResult = external?.success
        ? { mode: "external", modelVersion: m.extractedBy ?? "external", promptVersion: "external", raw: typeof m.extraction === "string" ? m.extraction : JSON.stringify(m.extraction), parsed: external.data, validationErrors: null, latencyMs: 0 }
        : await analyzeMessage({
        candidate: candidate
          ? { id: candidate.id, address: candidate.apartment.address, monthlyRent: candidate.apartment.monthlyRent, roomCount: candidate.apartment.roomCount, status: candidate.status, landlordName: candidate.contacts[0]?.name ?? "לא ידוע", viewingAt: candidate.viewingAt?.toISOString() ?? null }
          : null,
        message: { source, author, externalId: m.externalId, senderLabel: m.senderLabel, body: m.body, sentAtIso: m.sentAt, subject: m.subject ?? null },
        recentHistory: history.reverse().map((h) => ({ direction: h.direction, body: h.body, sentAtIso: h.sentAt.toISOString() })),
      });
      const full = analysis.parsed ? AnalysisOutputSchema.safeParse({ ...analysis.parsed, candidate_id: candidate?.id ?? null, source, message_external_id: m.externalId }) : null;
      const rec = await prisma.analysisRun.create({
        data: {
          messageId: stored.id,
          candidateId: candidate?.id ?? null,
          mode: analysis.mode,
          modelVersion: analysis.modelVersion,
          promptVersion: analysis.promptVersion,
          rawOutput: analysis.raw,
          validated: Boolean(full?.success),
          validationErrors: analysis.validationErrors ?? (full && !full.success ? JSON.stringify(full.error.issues) : null),
          output: full?.success ? JSON.stringify(full.data) : null,
          latencyMs: analysis.latencyMs,
          inputTokens: analysis.inputTokens ?? null,
          outputTokens: analysis.outputTokens ?? null,
        },
      });
      push("analyze", `mode=${analysis.mode} model=${analysis.modelVersion} validated=${Boolean(full?.success)} latency=${analysis.latencyMs}ms`, m.externalId);
      if (!full?.success || !analysis.parsed) {
        failures.push({ externalId: m.externalId, error: `validation failed: ${rec.validationErrors}` });
        if (candidate) await notify(opts.userId, "ניתוח AI נכשל באימות", `הודעה ${m.externalId}`, `/apartments/${candidate.id}`);
        continue;
      }
      // 5. Deterministic business rules
      if (candidate) await applyRules({ userId: opts.userId, candidateId: candidate.id, currentStatus: candidate.status as CandidateStatus, apartmentRent: candidate.apartment.monthlyRent, viewingAt: candidate.viewingAt, author, body: m.body, extraction: analysis.parsed, analysisId: rec.id, messageId: stored.id, externalId: m.externalId, push });
      else push("rules", "no candidate linked -> no CRM changes, review required", m.externalId);
      outputCount++;
    } catch (e) {
      failures.push({ externalId: m.externalId, error: (e as Error).message });
      push("error", (e as Error).message, m.externalId);
    }
  }

  // Deterministic sweep: contacted, last message is ours and the landlord has been silent for 12h+ → WAITING_RESPONSE
  const waiting = await prisma.candidate.findMany({ where: { userId: opts.userId, status: "CONTACTED", archivedAt: null }, include: { conversations: { include: { messages: { orderBy: { sentAt: "desc" }, take: 1 } } } } });
  for (const c of waiting) {
    const last = c.conversations.flatMap((cv) => cv.messages).sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())[0];
    if (last && last.direction === "outbound" && Date.now() - last.sentAt.getTime() > 12 * 3600_000) {
      await changeStatus({ userId: opts.userId, candidateId: c.id, to: "WAITING_RESPONSE", actor: "system", reason: "לא התקבלה תשובה מבעל הדירה מעל 12 שעות", evidenceMessageId: last.id });
      push("auto-apply", `status CONTACTED -> WAITING_RESPONSE (${c.id})`);
    }
  }

  const latencyMs = Date.now() - t0;
  const healthState = fetched.health.ok ? (provider.mode === "mock" ? "demo" : "connected") : fetched.health.state;
  await prisma.connection.update({
    where: { id: conn.id },
    data: { lastSyncCursor: encodeCursor(fetched.nextCursor) ?? conn.lastSyncCursor, lastSyncedAt: new Date(), state: healthState, lastError: fetched.health.ok ? null : fetched.health.note ?? fetched.health.state, health: JSON.stringify(fetched.health) },
  });
  // an empty report is recorded after all when it shows a problem or when a rule acted on it (a status moved on a timer)
  if (!run && (!fetched.health.ok || log.length > idleLogLength)) run = await openRun();
  if (run) {
    await prisma.ingestionRun.update({
      where: { id: run.id },
      data: { endedAt: new Date(), inputCount: fetched.messages.length, outputCount, skippedCount: skipped, failures: JSON.stringify(failures), latencyMs, log: JSON.stringify(log) },
    });
  }
  push("end", `output=${outputCount} skipped=${skipped} failures=${failures.length} latency=${latencyMs}ms`);
  return { runId: run?.id ?? null, provider: conn.provider, mode: provider.mode === "live" ? "live" : "mock", inputCount: fetched.messages.length, outputCount, skippedCount: skipped, failures, latencyMs, health: fetched.health, log };
}

const VIEWING_INTENTS: Extraction["detected_intent"][] = ["VIEWING_PROPOSAL", "VIEWING_CONFIRMATION", "VIEWING_CANCELLED"];

/** Business rules: what to auto-apply vs. propose. Pure code, no model involved. */
async function applyRules(a: {
  userId: string;
  candidateId: string;
  currentStatus: CandidateStatus;
  apartmentRent: number | null;
  viewingAt: Date | null;
  /** Who wrote the analyzed message. The student's own messages only ever drive the viewing stage. */
  author: "student" | "landlord";
  /** Text of the analyzed message, for checks the model's output must pass. */
  body: string;
  extraction: Extraction;
  analysisId: string;
  messageId: string;
  externalId: string;
  push: (s: string, d: string, id?: string) => void;
}) {
  const x = a.extraction;
  const student = a.author === "student";
  if (student && !VIEWING_INTENTS.includes(x.detected_intent)) {
    a.push("rules", `student message, intent ${x.detected_intent} -> no CRM changes`, a.externalId);
    return;
  }
  const propose = async (payload: ProposalPayload, reason: string) => {
    await prisma.proposal.create({ data: { candidateId: a.candidateId, analysisId: a.analysisId, kind: payload.kind, payload: JSON.stringify(payload), evidenceMessageId: a.messageId, reason } });
    await logAudit(a.candidateId, "ai", "proposal", `הצעת AI ממתינה לאישור: ${payload.summary_he}`, { reason, evidenceMessageId: a.messageId });
    await notify(a.userId, PROPOSAL_NOTICE_HE, payload.summary_he, candidateHref(a.candidateId));
    a.push("propose", `${payload.kind}: ${reason}`, a.externalId);
  };

  await logAudit(a.candidateId, "ai", "analysis", x.summary_he, { intent: x.detected_intent, confidence: x.confidence, evidenceMessageId: a.messageId });

  // Status
  const to = x.proposed_status;
  const forward = to ? isForwardTransition(a.currentStatus, to) : false;
  // From the student's own message only a forward move into a viewing stage is taken.
  const statusInScope = !student || (to != null && VIEWING_STATUSES.includes(to) && forward);
  if (to && to !== a.currentStatus && statusInScope) {
    const studentDecision = STUDENT_DECISION_STATUSES.includes(to);
    const canAuto = x.confidence >= AUTO_APPLY_MIN_CONFIDENCE && !studentDecision && forward;
    const summary = `שינוי סטטוס ל״${STATUS_LABELS_HE[to]}״`;
    if (canAuto) {
      await changeStatus({ userId: a.userId, candidateId: a.candidateId, to, actor: "ai", reason: x.summary_he, evidenceMessageId: a.messageId });
      await prisma.proposal.create({ data: { candidateId: a.candidateId, analysisId: a.analysisId, kind: "status", payload: JSON.stringify({ kind: "status", from: a.currentStatus, to, summary_he: summary }), evidenceMessageId: a.messageId, state: "auto_applied", reason: `confidence ${x.confidence}`, resolvedAt: new Date() } });
      a.push("auto-apply", `status ${a.currentStatus} -> ${to}`, a.externalId);
    } else {
      const why = studentDecision ? "החלטה שלך (דחייה) — לא מבוצעת אוטומטית" : !forward ? "מעבר אחורה בתהליך" : x.review_reason_he ?? "רמת ביטחון נמוכה";
      await propose({ kind: "status", from: a.currentStatus, to, summary_he: summary }, why);
    }
  }

  // A clear message that confirms the stage the card is already in settles older proposals to move it back.
  if (to && to === a.currentStatus && x.confidence >= AUTO_APPLY_MIN_CONFIDENCE && x.detected_intent !== "VIEWING_CANCELLED") {
    const closed = await closeOutdatedProposals(a.candidateId, { stageIsFresh: true });
    if (closed) a.push("rules", `closed ${closed} outdated proposal(s)`, a.externalId);
  }

  // Deterministic rule: a cancelled viewing must not leave the card showing a viewing. The model has no
  // "go back" status to propose, so the move back is proposed here, from the intent alone. It is a backward
  // move, so it waits for the student's approval like every other one; approving it also clears the old time.
  const alreadyMovingBack = Boolean(x.proposed_status && x.proposed_status !== a.currentStatus);
  if (x.detected_intent === "VIEWING_CANCELLED" && VIEWING_STATUSES.includes(a.currentStatus) && !alreadyMovingBack) {
    const pending = await prisma.proposal.findMany({ where: { candidateId: a.candidateId, kind: "status", state: "pending" }, select: { payload: true } });
    if (!pending.some((p) => (JSON.parse(p.payload) as { to?: string }).to === "CONTACTED")) {
      await propose({ kind: "status", from: a.currentStatus, to: "CONTACTED", summary_he: `${student ? "ביטלת" : "בעל הדירה ביטל"} את הסיור: להחזיר את הדירה ל״נוצר קשר״ ולמחוק את המועד` }, "ביטול סיור");
    }
  }

  // Facts -> field proposals (viewing time may auto-apply when it is a *proposal*, never a confirmation)
  for (const f of x.facts) {
    if (f.field === "viewing_time") {
      // The time mentioned in a cancellation is the viewing being cancelled, not a new one to record.
      if (x.detected_intent === "VIEWING_CANCELLED") continue;
      const iso = /^\d{4}-\d{2}-\d{2}T/.test(f.value) ? f.value : null;
      if (!iso) {
        await propose({ kind: "field", field: "viewing_time", current: a.viewingAt?.toISOString() ?? null, proposed: f.value, summary_he: `מועד סיור שהוזכר: ${f.value}` }, "מועד לא חד-משמעי");
        continue;
      }
      // The message names a weekday and the model's date falls on another one: never record it unasked.
      if (weekdayConflict(`${a.body}\n${f.evidence_quote ?? ""}`, iso)) {
        await propose({ kind: "field", field: "viewing_time", current: a.viewingAt?.toISOString() ?? null, proposed: iso, summary_he: `מועד סיור ${readableDates(f.value)}: היום בשבוע שבהודעה אינו תואם לתאריך, כדאי לבדוק מול ההודעה` }, "היום בשבוע אינו תואם לתאריך");
        continue;
      }
      const same = a.viewingAt && Math.abs(a.viewingAt.getTime() - Date.parse(iso)) < 60_000;
      if (same) continue;
      const conflict = Boolean(a.viewingAt);
      const confirmed = x.detected_intent === "VIEWING_CONFIRMATION";
      if ((!conflict || confirmed) && x.confidence >= AUTO_APPLY_MIN_CONFIDENCE && (x.detected_intent === "VIEWING_PROPOSAL" || confirmed)) {
        await prisma.candidate.update({ where: { id: a.candidateId }, data: { viewingAt: new Date(iso), viewingConfirmed: confirmed } });
        await logAudit(a.candidateId, "ai", "field_change", confirmed ? `מועד הסיור אושר${student ? "" : " על ידי בעל הדירה"}: ${readableDates(f.value)}` : `נרשם מועד סיור ${student ? "שהצעת" : "מוצע"} (טרם אושר): ${readableDates(f.value)}`, { field: "viewing_time", to: iso, confirmed, evidenceMessageId: a.messageId, evidence: f.evidence_quote });
        await closeOutdatedProposals(a.candidateId);
        a.push("auto-apply", `viewing_time=${iso} (${confirmed ? "confirmed" : "proposed"})`, a.externalId);
      } else {
        await propose({ kind: "field", field: "viewing_time", current: a.viewingAt?.toISOString() ?? null, proposed: iso, summary_he: `עדכון מועד סיור ל-${readableDates(f.value)}` }, conflict ? "סותר מועד קיים" : "נדרש אישור");
      }
    } else if (f.field === "monthly_rent" && !student) {
      const n = Number(String(f.value).replace(/[^\d]/g, ""));
      if (n && a.apartmentRent && n !== a.apartmentRent) {
        await propose({ kind: "field", field: "monthly_rent", current: String(a.apartmentRent), proposed: String(n), summary_he: `שכר הדירה בהודעה (${fmtMoney(n)}) שונה מהרשום (${fmtMoney(a.apartmentRent)})` }, "סתירה עם נתון קיים");
      }
    }
  }

  // Tasks (idempotent per message). A low-confidence reading does not get to add to the to-do list; a confident one
  // that merely asks for a human look (a contract, for example) still does.
  if (student && x.detected_intent !== "VIEWING_CONFIRMATION") return; // the student does not need a task about what they just wrote
  if (x.confidence < AUTO_APPLY_MIN_CONFIDENCE) {
    if (x.next_actions.length) a.push("task", `skipped ${x.next_actions.length} suggested task(s): low confidence`, a.externalId);
    return;
  }
  for (const [i, t] of x.next_actions.entries()) {
    const due = t.due_at && !Number.isNaN(Date.parse(t.due_at)) ? new Date(t.due_at) : null;
    const r = await createTask({ candidateId: a.candidateId, title: t.title_he, dueAt: due, source: "ai", dedupeKey: `ai:${a.externalId}:${i}` });
    a.push("task", `${r.created ? "created" : "exists"}: ${t.title_he}`, a.externalId);
  }
}
