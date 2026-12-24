"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { closeOutdatedProposals, changeStatus, createTask, deleteCandidate, logAudit, resolveProposal } from "@/lib/crm/service";
import { CandidateStatusSchema, initialStatus } from "@/lib/crm/status";
import { normalizeEmail, normalizePhone } from "@/lib/crm/phone";
import { runIngestion } from "@/lib/ingestion/pipeline";
import { encryptSecret } from "@/lib/integrations/secrets";
import { CirclesWhatsAppProvider } from "@/lib/integrations/circles";
import { providerForConnection } from "@/lib/integrations";

const ApartmentInput = z.object({
  address: z.string().min(2),
  neighborhood: z.string().optional(),
  monthlyRent: z.coerce.number().int().positive().optional(),
  roomCount: z.coerce.number().positive().optional(),
  sqm: z.coerce.number().int().positive().optional(),
  furnished: z.coerce.boolean().optional(),
  listingSource: z.string().optional(),
  listingUrl: z.string().url().optional().or(z.literal("")),
  description: z.string().optional(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  landlordName: z.string().min(1),
  landlordPhone: z.string().optional(),
  landlordEmail: z.string().optional(),
  notes: z.string().optional(),
});

function clean(fd: FormData) {
  const o: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string" && v.trim() !== "") o[k] = v.trim();
  if (fd.get("furnished") === "on") o.furnished = true;
  return o;
}

export async function createCandidateAction(fd: FormData) {
  const user = await requireUser();
  const parsed = ApartmentInput.safeParse(clean(fd));
  if (!parsed.success) return { error: "נא לבדוק את השדות: " + parsed.error.issues.map((i) => i.path.join(".")).join(", ") };
  const d = parsed.data;
  const apt = await prisma.apartment.create({ data: { address: d.address, neighborhood: d.neighborhood, monthlyRent: d.monthlyRent, roomCount: d.roomCount, sqm: d.sqm, furnished: d.furnished ?? false, listingSource: d.listingSource, listingUrl: d.listingUrl || null, description: d.description, imageUrl: d.imageUrl || null } });
  const cand = await prisma.candidate.create({ data: { userId: user.id, apartmentId: apt.id, status: initialStatus(normalizePhone(d.landlordPhone)), notes: d.notes, contacts: { create: { name: d.landlordName, phoneE164: normalizePhone(d.landlordPhone), email: normalizeEmail(d.landlordEmail) } } } });
  await logAudit(cand.id, "user", "candidate", "הדירה נוספה למעקב");
  revalidatePath("/apartments");
  redirect(`/apartments/${cand.id}`);
}

export async function updateCandidateAction(candidateId: string, fd: FormData) {
  const user = await requireUser();
  const cand = await prisma.candidate.findFirst({ where: { id: candidateId, userId: user.id }, include: { contacts: true } });
  if (!cand) return { error: "לא נמצא" };
  const parsed = ApartmentInput.safeParse(clean(fd));
  if (!parsed.success) return { error: "נא לבדוק את השדות" };
  const d = parsed.data;
  await prisma.apartment.update({ where: { id: cand.apartmentId }, data: { address: d.address, neighborhood: d.neighborhood ?? null, monthlyRent: d.monthlyRent ?? null, roomCount: d.roomCount ?? null, sqm: d.sqm ?? null, furnished: d.furnished ?? false, listingSource: d.listingSource ?? null, listingUrl: d.listingUrl || null, description: d.description ?? null, imageUrl: d.imageUrl || null } });
  await prisma.candidate.update({ where: { id: cand.id }, data: { notes: d.notes ?? null } });
  const contact = cand.contacts[0];
  const cdata = { name: d.landlordName, phoneE164: normalizePhone(d.landlordPhone), email: normalizeEmail(d.landlordEmail) };
  if (contact) await prisma.landlordContact.update({ where: { id: contact.id }, data: cdata });
  else await prisma.landlordContact.create({ data: { ...cdata, candidateId: cand.id } });
  await logAudit(cand.id, "user", "candidate", "פרטי הדירה עודכנו ידנית");
  await closeOutdatedProposals(cand.id);
  // The real phone number arrived: the card leaves "before first contact" on its own.
  if (cand.status === "NEEDS_CONTACT" && cdata.phoneE164) await changeStatus({ userId: user.id, candidateId: cand.id, to: "SAVED", actor: "system", reason: "הוזן טלפון של בעל הדירה" });
  revalidatePath(`/apartments/${cand.id}`);
  revalidatePath("/apartments");
  return { ok: true };
}

export async function archiveCandidateAction(candidateId: string) {
  const user = await requireUser();
  await prisma.candidate.updateMany({ where: { id: candidateId, userId: user.id }, data: { archivedAt: new Date() } });
  await logAudit(candidateId, "user", "candidate", "הדירה הועברה לארכיון");
  revalidatePath("/apartments");
  redirect("/apartments");
}

/** Permanent removal of a card and everything stored for it. `thenRedirect` is used from the card's own page. */
export async function deleteCandidateAction(candidateId: string, thenRedirect = false) {
  const user = await requireUser();
  const r = await deleteCandidate(user.id, candidateId);
  if ("error" in r) return r;
  for (const p of ["/apartments", "/discover", "/settings", "/"]) revalidatePath(p);
  if (thenRedirect) redirect("/apartments");
  return r;
}

export async function setStatusAction(candidateId: string, status: string) {
  const user = await requireUser();
  const s = CandidateStatusSchema.safeParse(status);
  if (!s.success) return { error: "סטטוס לא תקין" };
  await changeStatus({ userId: user.id, candidateId, to: s.data, actor: "user", reason: "עדכון ידני" });
  revalidatePath("/apartments");
  revalidatePath(`/apartments/${candidateId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function addTaskAction(candidateId: string, fd: FormData) {
  const user = await requireUser();
  const cand = await prisma.candidate.findFirst({ where: { id: candidateId, userId: user.id } });
  if (!cand) return { error: "לא נמצא" };
  const title = String(fd.get("title") || "").trim();
  if (!title) return { error: "חסר כותרת" };
  const due = String(fd.get("dueAt") || "");
  await createTask({ candidateId, title, dueAt: due ? new Date(due) : null, source: "manual" });
  revalidatePath(`/apartments/${candidateId}`);
  return { ok: true };
}

export async function setTaskStateAction(taskId: string, state: "open" | "done" | "dismissed") {
  const user = await requireUser();
  const t = await prisma.task.findFirst({ where: { id: taskId, candidate: { userId: user.id } } });
  if (!t) return { error: "לא נמצא" };
  await prisma.task.update({ where: { id: t.id }, data: { state } });
  await logAudit(t.candidateId, "user", "task", `${state === "done" ? "הושלמה" : state === "dismissed" ? "בוטלה" : "נפתחה מחדש"} משימה: ${t.title}`);
  revalidatePath(`/apartments/${t.candidateId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function editTaskAction(taskId: string, title: string, dueAt: string | null) {
  const user = await requireUser();
  const t = await prisma.task.findFirst({ where: { id: taskId, candidate: { userId: user.id } } });
  if (!t) return { error: "לא נמצא" };
  await prisma.task.update({ where: { id: t.id }, data: { title: title.trim() || t.title, dueAt: dueAt ? new Date(dueAt) : null } });
  await logAudit(t.candidateId, "user", "task", `משימה נערכה: ${title}`);
  revalidatePath(`/apartments/${t.candidateId}`);
  return { ok: true };
}

export async function addNoteAction(candidateId: string, fd: FormData) {
  const user = await requireUser();
  const cand = await prisma.candidate.findFirst({ where: { id: candidateId, userId: user.id } });
  if (!cand) return { error: "לא נמצא" };
  const note = String(fd.get("note") || "").trim();
  if (!note) return { error: "הערה ריקה" };
  await prisma.candidate.update({ where: { id: cand.id }, data: { notes: cand.notes ? `${cand.notes}\n${note}` : note } });
  await logAudit(cand.id, "user", "note", note);
  revalidatePath(`/apartments/${cand.id}`);
  return { ok: true };
}

export async function setViewingAction(candidateId: string, fd: FormData) {
  const user = await requireUser();
  const cand = await prisma.candidate.findFirst({ where: { id: candidateId, userId: user.id } });
  if (!cand) return { error: "לא נמצא" };
  const at = String(fd.get("viewingAt") || "");
  const confirmed = fd.get("confirmed") === "on";
  await prisma.candidate.update({ where: { id: cand.id }, data: { viewingAt: at ? new Date(at) : null, viewingConfirmed: at ? confirmed : false } });
  await logAudit(cand.id, "user", "field_change", at ? `מועד סיור עודכן ידנית (${confirmed ? "מאושר" : "טרם אושר"})` : "מועד הסיור הוסר", { viewingAt: at || null, confirmed });
  await closeOutdatedProposals(cand.id);
  revalidatePath(`/apartments/${cand.id}`);
  return { ok: true };
}

export async function resolveProposalAction(proposalId: string, approve: boolean) {
  const user = await requireUser();
  const p = await resolveProposal({ userId: user.id, proposalId, approve });
  revalidatePath(`/apartments/${p.candidateId}`);
  revalidatePath("/apartments");
  revalidatePath("/");
  return { ok: true };
}

export async function linkConversationAction(conversationId: string, candidateId: string | null) {
  const user = await requireUser();
  const convo = await prisma.conversation.findFirst({ where: { id: conversationId, userId: user.id } });
  if (!convo) return { error: "לא נמצא" };
  if (candidateId) {
    const cand = await prisma.candidate.findFirst({ where: { id: candidateId, userId: user.id } });
    if (!cand) return { error: "דירה לא נמצאה" };
  }
  await prisma.conversation.update({ where: { id: conversationId }, data: { candidateId, needsReview: !candidateId } });
  if (candidateId) await logAudit(candidateId, "user", "message", `השיחה ״${convo.title}״ שויכה ידנית לדירה זו`);
  revalidatePath("/settings");
  return { ok: true };
}

export async function runSyncAction(connectionId: string) {
  const user = await requireUser();
  try {
    const s = await runIngestion({ userId: user.id, connectionId, trigger: "manual" });
    revalidatePath("/settings");
    revalidatePath("/apartments");
    revalidatePath("/");
    return { ok: true, summary: `נקלטו ${s.outputCount} הודעות, ${s.skippedCount} כפילויות דולגו, ${s.failures.length} שגיאות` };
  } catch (e) {
    revalidatePath("/settings");
    return { error: (e as Error).message };
  }
}

export async function resetDemoCursorAction(connectionId: string) {
  const user = await requireUser();
  await prisma.connection.updateMany({ where: { id: connectionId, userId: user.id }, data: { lastSyncCursor: null } });
  revalidatePath("/settings");
  return { ok: true };
}

export async function toggleAllowlistAction(allowId: string, enabled: boolean) {
  const user = await requireUser();
  await prisma.chatAllowlist.updateMany({ where: { id: allowId, connection: { userId: user.id } }, data: { enabled } });
  revalidatePath("/settings");
  return { ok: true };
}

export async function upsertAllowlistAction(connectionId: string, externalChatId: string, label: string, candidateId: string | null) {
  const user = await requireUser();
  const conn = await prisma.connection.findFirst({ where: { id: connectionId, userId: user.id } });
  if (!conn) return { error: "לא נמצא" };
  await prisma.chatAllowlist.upsert({ where: { connectionId_externalChatId: { connectionId, externalChatId } }, update: { label, candidateId, enabled: true }, create: { connectionId, externalChatId, label, candidateId } });
  revalidatePath("/settings");
  return { ok: true };
}

export async function removeAllowlistAction(allowId: string) {
  const user = await requireUser();
  await prisma.chatAllowlist.deleteMany({ where: { id: allowId, connection: { userId: user.id } } });
  revalidatePath("/settings");
  return { ok: true };
}

export async function saveCirclesKeyAction(fd: FormData) {
  const user = await requireUser();
  const key = String(fd.get("apiKey") || "").trim();
  if (!key.startsWith("circ_")) return { error: "מפתח Circles מתחיל ב-circ_" };
  const health = await new CirclesWhatsAppProvider(key).checkHealth();
  await prisma.connection.upsert({
    where: { userId_provider: { userId: user.id, provider: "circles" } },
    update: { secretRef: await encryptSecret(key), state: health.ok ? "connected" : health.state, lastError: health.ok ? null : health.note ?? null, health: JSON.stringify(health) },
    create: { userId: user.id, provider: "circles", secretRef: await encryptSecret(key), state: health.ok ? "connected" : health.state, lastError: health.ok ? null : health.note ?? null, health: JSON.stringify(health) },
  });
  revalidatePath("/settings");
  return health.ok ? { ok: true } : { error: `המפתח נשמר אך הבדיקה נכשלה: ${health.note ?? health.state}` };
}

export async function refreshChatsAction(connectionId: string) {
  const user = await requireUser();
  const conn = await prisma.connection.findFirst({ where: { id: connectionId, userId: user.id } });
  if (!conn) return { error: "לא נמצא" };
  const { provider, reason } = await providerForConnection(conn.id);
  if (!provider) return { error: reason ?? "לא זמין" };
  const r = await provider.listChats();
  await prisma.connection.update({ where: { id: conn.id }, data: { state: r.health.ok ? (provider.mode === "mock" ? "demo" : "connected") : r.health.state, lastError: r.health.ok ? null : r.health.note ?? null, health: JSON.stringify({ ...r.health, chats: r.chats }) } });
  revalidatePath("/settings");
  return r.health.ok ? { ok: true, chats: r.chats } : { error: r.health.note ?? r.health.state };
}

export async function disconnectAction(connectionId: string, deleteData: boolean) {
  const user = await requireUser();
  const conn = await prisma.connection.findFirst({ where: { id: connectionId, userId: user.id } });
  if (!conn) return { error: "לא נמצא" };
  if (deleteData) {
    await prisma.conversation.deleteMany({ where: { userId: user.id, provider: conn.provider } });
  }
  await prisma.connection.update({ where: { id: conn.id }, data: { secretRef: null, state: conn.provider.startsWith("mock") ? "demo" : "disconnected", lastSyncCursor: null, lastError: null, health: null } });
  revalidatePath("/settings");
  return { ok: true };
}

export async function markNotificationsReadAction() {
  const user = await requireUser();
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/");
  revalidatePath("/settings");
  return { ok: true };
}

export async function generateAgentKeyAction(provider: "mac_whatsapp" | "make" | "listings" = "mac_whatsapp") {
  const user = await requireUser();
  if (provider !== "mac_whatsapp" && provider !== "make" && provider !== "listings") return { error: "provider לא תקין" };
  const { newAgentKey, keyRef } = await import("@/lib/integrations/agent-key");
  const key = newAgentKey();
  await prisma.connection.upsert({
    where: { userId_provider: { userId: user.id, provider } },
    update: { secretRef: await keyRef(key), state: "needs_setup", lastError: null },
    create: { userId: user.id, provider, secretRef: await keyRef(key), state: "needs_setup" },
  });
  revalidatePath("/settings");
  return { ok: true, key };
}

/** «דירות חדשות»: the student picks a delivered listing; only then a CRM card exists. */
export async function addLeadAction(leadId: string) {
  const user = await requireUser();
  const { addLeadToPipeline } = await import("@/lib/listings/intake");
  const r = await addLeadToPipeline(user.id, leadId);
  revalidatePath("/apartments");
  revalidatePath("/discover");
  return r;
}

/** Locate listings that have no position yet (a few per call; the geocoder allows one request per second). */
export async function geocodePendingAction() {
  const user = await requireUser();
  const { geocodePending } = await import("@/lib/listings/intake");
  const r = await geocodePending(user.id, 4);
  revalidatePath("/discover");
  return r;
}

export async function restoreLeadAction(leadId: string) {
  const user = await requireUser();
  await prisma.listingLead.updateMany({ where: { id: leadId, userId: user.id, state: "dismissed" }, data: { state: "new" } });
  revalidatePath("/apartments");
  revalidatePath("/discover");
  return { ok: true };
}

export async function dismissLeadAction(leadId: string) {
  const user = await requireUser();
  await prisma.listingLead.updateMany({ where: { id: leadId, userId: user.id, state: "new" }, data: { state: "dismissed" } });
  revalidatePath("/apartments");
  revalidatePath("/discover");
  return { ok: true };
}

/** Assistant page: the student's own wording of a process 2 draft. */
export async function saveDraftAction(leadId: string, text: string) {
  const user = await requireUser();
  const { saveDraftText } = await import("@/lib/listings/outreach-edit");
  const r = await saveDraftText(user.id, leadId, String(text ?? ""));
  revalidatePath("/assistant");
  revalidatePath("/discover");
  return r;
}

/** Assistant page: the student marks a draft as sent, or takes the mark back. The site itself sends nothing. */
export async function setDraftSentAction(leadId: string, sent: boolean) {
  const user = await requireUser();
  const { setDraftSent } = await import("@/lib/listings/outreach-edit");
  const r = await setDraftSent(user.id, leadId, sent === true);
  for (const path of ["/assistant", "/apartments", "/discover", "/"]) revalidatePath(path);
  return r;
}

/** Settings → «איתור דירות»: which Google Sheet to read listings from (view-by-link), or none. */
export async function saveListingsSheetAction(url: string) {
  const user = await requireUser();
  const { parseSheetUrl, setSheetConfig, syncSheet } = await import("@/lib/listings/sheet-sync");
  const trimmed = url.trim();
  const ref = trimmed ? parseSheetUrl(trimmed) : null;
  if (trimmed && !ref) return { error: "זה לא נראה כמו קישור לגיליון Google Sheets" };
  await setSheetConfig(user.id, ref);
  const r = ref ? await syncSheet(user.id, { force: true }) : null;
  for (const p of ["/settings", "/apartments", "/discover"]) revalidatePath(p);
  return { ok: true, sync: r };
}

export async function syncListingsSheetAction() {
  const user = await requireUser();
  const { syncSheet } = await import("@/lib/listings/sheet-sync");
  const r = await syncSheet(user.id, { force: true });
  for (const p of ["/settings", "/apartments", "/discover"]) revalidatePath(p);
  return r;
}

/** Process 1 from the search page: the student pastes a listing and the site runs the whole process. */
export async function processListingTextAction(input: { text: string; source?: string; sourceUrl?: string }) {
  const user = await requireUser();
  const url = input.sourceUrl?.trim();
  if (url && !z.string().url().safeParse(url).success) return { status: "error" as const, error: "הקישור למודעה אינו תקין", runId: null };
  const { processListingText } = await import("@/lib/listings/process");
  const r = await processListingText(user.id, { text: input.text, source: input.source || "הודבקה באתר", sourceUrl: url || null }, { trigger: "manual" });
  for (const p of ["/discover", "/apartments"]) revalidatePath(p);
  revalidatePath("/", "layout");
  return r;
}

/** Process 1: what the student is looking for. Saving scores every listing again. */
export async function savePreferencesAction(input: Record<string, unknown>) {
  const user = await requireUser();
  const { PreferenceSchema } = await import("@/lib/listings/match");
  const p = PreferenceSchema.safeParse(input);
  if (!p.success) return { error: "ערך לא תקין: " + p.error.issues.map((i) => i.path.join(".")).join(", ") };
  const data = { ...p.data, alertEmail: p.data.alertEmail ?? null };
  await prisma.searchPreference.upsert({ where: { userId: user.id }, update: data, create: { userId: user.id, ...data } });
  const { rescoreAll } = await import("@/lib/listings/score");
  const n = await rescoreAll(user.id);
  revalidatePath("/discover");
  return { ok: true, rescored: n };
}

/** The signed-in user replaces their own password; every other session of the account is signed out. */
export async function changePasswordAction(input: { current: string; next: string }) {
  const user = await requireUser();
  const { PASSWORD_MIN, withinLimit } = await import("@/lib/auth/limits");
  const { currentSessionId, hashPassword, verifyPassword } = await import("@/lib/auth");
  if (!(await withinLimit("LOGIN_LIMITER", `password:${user.id}`))) return { error: "יותר מדי ניסיונות. נסו שוב בעוד דקה." };
  const next = String(input.next ?? "");
  if (next.length < PASSWORD_MIN) return { error: `הסיסמה החדשה צריכה להיות באורך ${PASSWORD_MIN} תווים לפחות` };
  if (next.length > 200) return { error: "הסיסמה החדשה ארוכה מדי" };
  if (!(await verifyPassword(String(input.current ?? ""), user.passwordHash))) return { error: "הסיסמה הנוכחית אינה נכונה" };
  if (next === input.current) return { error: "הסיסמה החדשה זהה לנוכחית" };
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  const keep = await currentSessionId();
  const others = await prisma.session.deleteMany({ where: { userId: user.id, ...(keep ? { id: { not: keep } } : {}) } });
  return { ok: true, signedOut: others.count };
}

/** Settings → «החשבון שלי»: the e-mail the account signs in with. */
export async function changeEmailAction(input: { password: string; email: string }) {
  const user = await requireUser();
  const { withinLimit } = await import("@/lib/auth/limits");
  if (!(await withinLimit("LOGIN_LIMITER", `password:${user.id}`))) return { error: "יותר מדי ניסיונות. נסו שוב בעוד דקה." };
  const { changeEmail } = await import("@/lib/auth/account");
  const r = await changeEmail(user.id, { password: String(input.password ?? ""), email: String(input.email ?? "") });
  if ("ok" in r) revalidatePath("/settings");
  return r;
}

/* ---------- Process 4: contract analysis ---------- */

const contractPaths = (analysisId: string, candidateIds: (string | null | undefined)[]) => {
  for (const path of ["/contracts", `/contracts/${analysisId}`, "/apartments", "/"]) revalidatePath(path);
  for (const id of candidateIds) if (id) revalidatePath(`/apartments/${id}`);
};

/** The student approves questions from a contract analysis; a follow-up message is built on the apartment card. */
export async function prepareFollowupAction(analysisId: string, input: { questionIds: string[]; candidateId: string | null }) {
  const user = await requireUser();
  const { prepareFollowup } = await import("@/lib/contracts/followup");
  const questionIds = Array.isArray(input?.questionIds) ? input.questionIds.map(String).slice(0, 100) : [];
  const candidateId = input?.candidateId ? String(input.candidateId) : null;
  const r = await prepareFollowup(user.id, String(analysisId), { questionIds, candidateId });
  contractPaths(analysisId, [candidateId]);
  return r;
}

export async function saveFollowupTextAction(analysisId: string, text: string) {
  const user = await requireUser();
  const { saveFollowupText } = await import("@/lib/contracts/followup");
  const r = await saveFollowupText(user.id, String(analysisId), String(text ?? ""));
  contractPaths(analysisId, []);
  return r;
}

/** The site sends nothing: the student marks the message as sent after sending it themself. */
export async function setFollowupSentAction(analysisId: string, sent: boolean) {
  const user = await requireUser();
  const { setFollowupSent } = await import("@/lib/contracts/followup");
  const row = await prisma.contractAnalysis.findFirst({ where: { id: String(analysisId), userId: user.id }, select: { candidateId: true } });
  const r = await setFollowupSent(user.id, String(analysisId), sent === true);
  contractPaths(analysisId, [row?.candidateId]);
  return r;
}

export async function discardFollowupAction(analysisId: string) {
  const user = await requireUser();
  const { discardFollowup } = await import("@/lib/contracts/followup");
  const row = await prisma.contractAnalysis.findFirst({ where: { id: String(analysisId), userId: user.id }, select: { candidateId: true } });
  const r = await discardFollowup(user.id, String(analysisId));
  contractPaths(analysisId, [row?.candidateId]);
  return r;
}

export async function deleteAnalysisAction(analysisId: string) {
  const user = await requireUser();
  const { deleteAnalysis } = await import("@/lib/contracts/followup");
  const row = await prisma.contractAnalysis.findFirst({ where: { id: String(analysisId), userId: user.id }, select: { candidateId: true } });
  const r = await deleteAnalysis(user.id, String(analysisId));
  contractPaths(analysisId, [row?.candidateId]);
  return r;
}
