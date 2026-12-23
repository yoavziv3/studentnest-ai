import { prisma } from "@/lib/db";

/** Title of the notification that asks the student to decide on an AI proposal. */
export const PROPOSAL_NOTICE_HE = "הצעת AI ממתינה לאישור";
/** The same notification once nothing is left to decide. */
export const PROPOSAL_HANDLED_HE = "הצעת AI שכבר טופלה";

export const candidateHref = (candidateId: string) => `/apartments/${candidateId}`;

const key = (href: string | null, body: string | null) => `${href ?? ""}\n${body ?? ""}`;

/** The proposals still waiting, in the form their notifications were written: card link and summary. */
async function pendingKeys(userId: string): Promise<Set<string>> {
  const rows = await prisma.proposal.findMany({ where: { state: "pending", candidate: { userId } }, select: { candidateId: true, payload: true } });
  return new Set(rows.map((p) => key(candidateHref(p.candidateId), (JSON.parse(p.payload) as { summary_he?: string }).summary_he ?? "")));
}

/**
 * Latest notifications. `handled` marks a request for approval whose proposal was already decided (or whose card
 * is gone). It is worked out from the proposals themselves, so notifications written long ago are covered too.
 */
export async function listNotifications(userId: string, take: number) {
  const [rows, pending] = await Promise.all([
    prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take }),
    pendingKeys(userId),
  ]);
  return rows.map((n) => {
    const handled = n.title === PROPOSAL_NOTICE_HE && !pending.has(key(n.href, n.body));
    return { ...n, handled, title: handled ? PROPOSAL_HANDLED_HE : n.title };
  });
}

/** Number on the bell: unread notifications, without approval requests that no longer need an answer. */
export async function countUnread(userId: string): Promise<number> {
  const [rows, pending] = await Promise.all([
    prisma.notification.findMany({ where: { userId, readAt: null }, select: { title: true, body: true, href: true } }),
    pendingKeys(userId),
  ]);
  return rows.filter((n) => n.title !== PROPOSAL_NOTICE_HE || pending.has(key(n.href, n.body))).length;
}
