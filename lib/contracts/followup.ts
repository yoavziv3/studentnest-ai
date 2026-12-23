import { prisma } from "@/lib/db";
import { createTask, logAudit } from "@/lib/crm/service";
import { parseReport } from "./view";

/**
 * The link from process 4 to process 3: the questions from the analysis become a follow-up message to
 * the landlord on the apartment card, only after the student approves it. The text is put together in
 * code from the questions the student ticked. The site never sends it: the student copies it or opens
 * WhatsApp, sends it there, and marks it here as sent.
 */

export interface Followup {
  questionIds: string[];
  /** The message as the code put it together. */
  text: string;
  /** The student's own wording, when they edited it. */
  edited: string | null;
  createdAt: string;
  sentAt: string | null;
}

export const FOLLOWUP_MAX_LENGTH = 3000;
const TASK_TITLE = "לשלוח לבעל הדירה את השאלות על החוזה";
const taskKey = (analysisId: string) => `contract-followup:${analysisId}`;

export function parseFollowup(text: string | null | undefined): Followup | null {
  if (!text) return null;
  try { return JSON.parse(text) as Followup; } catch { return null; }
}

export const followupMessage = (f: Pick<Followup, "text" | "edited">): string => f.edited ?? f.text;

export function followupText(questions: string[], landlordName?: string | null): string {
  const name = (landlordName ?? "").trim();
  const intro = questions.length === 1 ? "עברתי על טיוטת חוזה השכירות ויש לי שאלה אחת לפני החתימה:" : "עברתי על טיוטת חוזה השכירות ויש לי כמה שאלות לפני החתימה:";
  return [`שלום${name ? ` ${name}` : ""},`, intro, ...questions.map((q, i) => `${i + 1}. ${q}`), "אשמח לתשובה. תודה!"].join("\n");
}

type Result = { ok: true } | { error: string };

/** The student approves a set of questions; the message is built and attached to the apartment card. */
export async function prepareFollowup(userId: string, analysisId: string, input: { questionIds: string[]; candidateId: string | null }): Promise<Result> {
  const row = await prisma.contractAnalysis.findFirst({ where: { id: analysisId, userId } });
  const report = parseReport(row?.report);
  if (!row || row.state !== "done" || !report) return { error: "הניתוח לא נמצא." };
  if (parseFollowup(row.followup)?.sentAt) return { error: "ההודעה כבר סומנה כנשלחה." };
  const chosen = report.questions.filter((q) => input.questionIds.includes(q.id));
  if (chosen.length === 0) return { error: "יש לבחור לפחות שאלה אחת." };

  let candidate: { id: string; contacts: { name: string }[] } | null = null;
  if (input.candidateId) {
    candidate = await prisma.candidate.findFirst({ where: { id: input.candidateId, userId }, select: { id: true, contacts: { select: { name: true }, take: 1 } } });
    if (!candidate) return { error: "הדירה שנבחרה לא נמצאה." };
  }
  const text = followupText(chosen.map((q) => q.text), candidate?.contacts[0]?.name);
  if (text.length > FOLLOWUP_MAX_LENGTH) return { error: `ההודעה ארוכה מדי (עד ${FOLLOWUP_MAX_LENGTH} תווים). בחרו פחות שאלות.` };
  const followup: Followup = { questionIds: chosen.map((q) => q.id), text, edited: null, createdAt: new Date().toISOString(), sentAt: null };

  // moving the message to another card takes the task with it
  if (row.candidateId && row.candidateId !== candidate?.id) await prisma.task.deleteMany({ where: { candidateId: row.candidateId, dedupeKey: taskKey(row.id), state: "open" } });
  await prisma.contractAnalysis.update({ where: { id: row.id }, data: { followup: JSON.stringify(followup), candidateId: candidate?.id ?? null } });
  if (candidate) {
    const { created } = await createTask({ candidateId: candidate.id, title: TASK_TITLE, dedupeKey: taskKey(row.id), actor: "user" });
    if (!created) await prisma.task.updateMany({ where: { candidateId: candidate.id, dedupeKey: taskKey(row.id) }, data: { state: "open" } });
    await logAudit(candidate.id, "user", "contract", `אושרה הודעת המשך לבעל הדירה עם ${chosen.length} שאלות מניתוח החוזה "${row.fileName}"`, { analysisId: row.id });
  }
  return { ok: true };
}

/** The student's own wording of the message; an empty text returns to the wording the code built. */
export async function saveFollowupText(userId: string, analysisId: string, text: string): Promise<Result> {
  const row = await prisma.contractAnalysis.findFirst({ where: { id: analysisId, userId } });
  const followup = parseFollowup(row?.followup);
  if (!row || !followup) return { error: "אין הודעה לעריכה." };
  if (followup.sentAt) return { error: "ההודעה כבר סומנה כנשלחה." };
  const edited = text.replace(/\r\n/g, "\n").trim();
  if (edited.length > FOLLOWUP_MAX_LENGTH) return { error: `ההודעה ארוכה מדי (עד ${FOLLOWUP_MAX_LENGTH} תווים).` };
  await prisma.contractAnalysis.update({ where: { id: row.id }, data: { followup: JSON.stringify({ ...followup, edited: edited && edited !== followup.text ? edited : null }) } });
  return { ok: true };
}

/** The student sent the message themself and marks it here, or takes the mark back. */
export async function setFollowupSent(userId: string, analysisId: string, sent: boolean): Promise<Result> {
  const row = await prisma.contractAnalysis.findFirst({ where: { id: analysisId, userId } });
  const followup = parseFollowup(row?.followup);
  if (!row || !followup) return { error: "אין הודעה לסימון." };
  if (Boolean(followup.sentAt) === sent) return { ok: true };
  await prisma.contractAnalysis.update({ where: { id: row.id }, data: { followup: JSON.stringify({ ...followup, sentAt: sent ? new Date().toISOString() : null }) } });
  if (row.candidateId) {
    await prisma.task.updateMany({ where: { candidateId: row.candidateId, dedupeKey: taskKey(row.id) }, data: { state: sent ? "done" : "open" } });
    await logAudit(row.candidateId, "user", "contract", sent ? "סומן שהשאלות על החוזה נשלחו לבעל הדירה" : "בוטל הסימון שהשאלות על החוזה נשלחו", { analysisId: row.id });
  }
  return { ok: true };
}

/** Drops the approved message (not the analysis). */
export async function discardFollowup(userId: string, analysisId: string): Promise<Result> {
  const row = await prisma.contractAnalysis.findFirst({ where: { id: analysisId, userId } });
  if (!row || !row.followup) return { error: "אין הודעה למחיקה." };
  if (row.candidateId) await prisma.task.deleteMany({ where: { candidateId: row.candidateId, dedupeKey: taskKey(row.id), state: "open" } });
  await prisma.contractAnalysis.update({ where: { id: row.id }, data: { followup: null } });
  return { ok: true };
}

/** Removes one analysis of the student's own, with its open task. */
export async function deleteAnalysis(userId: string, analysisId: string): Promise<Result> {
  const row = await prisma.contractAnalysis.findFirst({ where: { id: analysisId, userId } });
  if (!row) return { error: "הניתוח לא נמצא." };
  if (row.candidateId) await prisma.task.deleteMany({ where: { candidateId: row.candidateId, dedupeKey: taskKey(row.id), state: "open" } });
  await prisma.contractAnalysis.delete({ where: { id: row.id } });
  return { ok: true };
}
