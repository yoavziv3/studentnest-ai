import { fmtMoney, readableDates } from "@/lib/utils";
import { prisma } from "@/lib/db";
import { isForwardTransition, isValidStatus, STATUS_LABELS_HE, type CandidateStatus, PRE_VIEWING_STATUSES } from "./status";

export type Actor = "user" | "ai" | "system";

export async function logAudit(candidateId: string, actor: Actor, type: string, summary: string, data?: unknown) {
  return prisma.auditEvent.create({
    data: { candidateId, actor, type, summary, data: data === undefined ? null : JSON.stringify(data) },
  });
}

export async function notify(userId: string, title: string, body?: string, href?: string) {
  return prisma.notification.create({ data: { userId, title, body: body ?? null, href: href ?? null } });
}

/**
 * Close the waiting AI proposals that the card has already moved past, so approving one can no longer undo newer
 * news. A proposal is outdated when it asks for what the card already shows (same stage, viewing time or rent), or,
 * when the current stage was just set or confirmed again, when it asks to go back to an earlier stage.
 * Proposals that still need a decision (a rejection, a price gap, a different time) stay open.
 */
export async function closeOutdatedProposals(candidateId: string, opts: { stageIsFresh?: boolean; exceptId?: string } = {}) {
  const cand = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: { status: true, viewingAt: true, apartment: { select: { monthlyRent: true } }, proposals: { where: { state: "pending" } } },
  });
  if (!cand) return 0;
  const status = cand.status as CandidateStatus;
  const outdated = cand.proposals.filter((p) => {
    if (p.id === opts.exceptId) return false;
    const x = JSON.parse(p.payload) as ProposalPayload;
    if (x.kind === "status") return x.to === status || (Boolean(opts.stageIsFresh) && isValidStatus(x.to) && !isForwardTransition(status, x.to));
    if (x.field === "viewing_time") return cand.viewingAt != null && Math.abs(cand.viewingAt.getTime() - Date.parse(x.proposed)) < 60_000;
    if (x.field === "monthly_rent") return cand.apartment.monthlyRent != null && Number(x.proposed) === cand.apartment.monthlyRent;
    return false;
  });
  for (const p of outdated) {
    await prisma.proposal.update({ where: { id: p.id }, data: { state: "superseded", resolvedAt: new Date() } });
    await logAudit(candidateId, "system", "proposal", `הצעת AI נסגרה כי כבר אינה רלוונטית: ${(JSON.parse(p.payload) as ProposalPayload).summary_he}`, { proposalId: p.id });
  }
  return outdated.length;
}

/** Manual or approved status change. Always logged. */
export async function changeStatus(opts: {
  userId: string;
  candidateId: string;
  to: string;
  actor: Actor;
  reason?: string;
  evidenceMessageId?: string | null;
  /** The proposal being approved right now; it is marked approved by the caller, not closed as outdated. */
  proposalId?: string;
}) {
  if (!isValidStatus(opts.to)) throw new Error(`invalid status ${opts.to}`);
  const cand = await prisma.candidate.findFirst({ where: { id: opts.candidateId, userId: opts.userId } });
  if (!cand) throw new Error("candidate not found");
  const from = cand.status as CandidateStatus;
  if (from === opts.to) return cand;
  const clearsViewing = PRE_VIEWING_STATUSES.includes(opts.to) && cand.viewingAt != null;
  const updated = await prisma.candidate.update({
    where: { id: cand.id },
    data: {
      status: opts.to,
      viewingConfirmed: opts.to === "VIEWING_CONFIRMED" ? true : opts.to === "VIEWING_PROPOSED" || clearsViewing ? false : cand.viewingConfirmed,
      // Going back to a stage before any viewing (for example after a cancellation) drops the old time.
      ...(clearsViewing ? { viewingAt: null } : {}),
    },
  });
  await logAudit(cand.id, opts.actor, "status_change", `הסטטוס שונה מ״${STATUS_LABELS_HE[from]}״ ל״${STATUS_LABELS_HE[opts.to]}״`, {
    from,
    to: opts.to,
    reason: opts.reason ?? null,
    clearedViewingAt: clearsViewing ? cand.viewingAt?.toISOString() : undefined,
    evidenceMessageId: opts.evidenceMessageId ?? null,
  });
  await closeOutdatedProposals(cand.id, { stageIsFresh: true, exceptId: opts.proposalId });
  return updated;
}

/** Idempotent task creation: same (candidateId, dedupeKey) never creates twice. */
export async function createTask(opts: {
  candidateId: string;
  title: string;
  dueAt?: Date | null;
  source?: "manual" | "ai";
  dedupeKey?: string | null;
  actor?: Actor;
}) {
  if (opts.dedupeKey) {
    const existing = await prisma.task.findUnique({ where: { candidateId_dedupeKey: { candidateId: opts.candidateId, dedupeKey: opts.dedupeKey } } });
    if (existing) return { task: existing, created: false };
  }
  const task = await prisma.task.create({
    data: { candidateId: opts.candidateId, title: opts.title, dueAt: opts.dueAt ?? null, source: opts.source ?? "manual", dedupeKey: opts.dedupeKey ?? null },
  });
  await logAudit(opts.candidateId, opts.actor ?? (opts.source === "ai" ? "ai" : "user"), "task", `נוספה משימה: ${opts.title}`, { taskId: task.id });
  return { task, created: true };
}

export interface StatusProposalPayload { kind: "status"; from: string; to: string; summary_he: string }
export interface FieldProposalPayload { kind: "field"; field: "viewing_time" | "monthly_rent" | "notes"; current: string | null; proposed: string; summary_he: string }
export type ProposalPayload = StatusProposalPayload | FieldProposalPayload;

/** Resolve a pending AI proposal. Approval applies the change and logs it with evidence. */
export async function resolveProposal(opts: { userId: string; proposalId: string; approve: boolean }) {
  const p = await prisma.proposal.findFirst({ where: { id: opts.proposalId, candidate: { userId: opts.userId } }, include: { candidate: true } });
  if (!p) throw new Error("proposal not found");
  if (p.state !== "pending") return p;
  const payload = JSON.parse(p.payload) as ProposalPayload;
  if (opts.approve) {
    if (payload.kind === "status") {
      await changeStatus({ userId: opts.userId, candidateId: p.candidateId, to: payload.to, actor: "user", reason: `אישור הצעת AI: ${payload.summary_he}`, evidenceMessageId: p.evidenceMessageId, proposalId: p.id });
    } else if (payload.field === "viewing_time") {
      await prisma.candidate.update({ where: { id: p.candidateId }, data: { viewingAt: new Date(payload.proposed) } });
      await logAudit(p.candidateId, "user", "field_change", `מועד הסיור עודכן ל-${readableDates(payload.proposed)} (אישור הצעת AI)`, { field: "viewing_time", from: payload.current, to: payload.proposed, evidenceMessageId: p.evidenceMessageId });
    } else if (payload.field === "monthly_rent") {
      await prisma.apartment.update({ where: { id: p.candidate.apartmentId }, data: { monthlyRent: Number(payload.proposed) } });
      await logAudit(p.candidateId, "user", "field_change", `שכר הדירה עודכן ל-${fmtMoney(Number(payload.proposed))} (אישור הצעת AI)`, { field: "monthly_rent", from: payload.current, to: payload.proposed, evidenceMessageId: p.evidenceMessageId });
    }
    await closeOutdatedProposals(p.candidateId, { exceptId: p.id });
  } else {
    await logAudit(p.candidateId, "user", "proposal", `הצעת AI נדחתה: ${payload.summary_he}`, { proposalId: p.id });
  }
  return prisma.proposal.update({ where: { id: p.id }, data: { state: opts.approve ? "approved" : "rejected", resolvedAt: new Date() } });
}

/**
 * Permanently remove a card: its conversations and their messages, analyses, proposals, tasks, contacts and
 * history. The chat approvals that pointed at it are removed too, so nothing more is read for it. A listing
 * it came from is marked dismissed (it does not come back into «דירות חדשות», and the sheet sync still
 * recognises it as known). The apartment row goes when no other card uses it.
 */
export async function deleteCandidate(userId: string, candidateId: string): Promise<{ ok: true; address: string } | { error: string }> {
  const cand = await prisma.candidate.findFirst({ where: { id: candidateId, userId }, include: { apartment: true, conversations: { select: { id: true, externalChatId: true } } } });
  if (!cand) return { error: "הדירה לא נמצאה" };
  const chatIds = cand.conversations.map((c) => c.externalChatId);
  await prisma.chatAllowlist.deleteMany({ where: { connection: { userId }, OR: [{ candidateId }, ...(chatIds.length ? [{ externalChatId: { in: chatIds } }] : [])] } });
  await prisma.conversation.deleteMany({ where: { candidateId } });
  await prisma.analysisRun.deleteMany({ where: { candidateId } });
  await prisma.listingLead.updateMany({ where: { userId, candidateId }, data: { state: "dismissed", candidateId: null } });
  await prisma.candidate.delete({ where: { id: candidateId } });
  if ((await prisma.candidate.count({ where: { apartmentId: cand.apartmentId } })) === 0) await prisma.apartment.delete({ where: { id: cand.apartmentId } });
  return { ok: true, address: cand.apartment.address };
}
