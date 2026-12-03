import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { connectionForAgentKey } from "@/lib/ingestion/agent-auth";
import { TERMINAL_STATUSES, type CandidateStatus } from "@/lib/crm/status";

/**
 * GET /api/agent/contacts — landlord contacts of the agent's user (phone E.164 + name + apartment),
 * plus explicitly approved chat ids. `addedAt` is when the apartment was added: the agent sends only messages from then on. The Mac agent uses this to find the right WhatsApp chats itself.
 * `closed` marks a card that is signed, rejected or unavailable: the agent does not read or send that chat at all
 * (the site would drop its messages anyway), and chats approved for such a card are left out of `approvedChatIds`.
 * Auth: `Authorization: Bearer sna_…`.
 */
export async function GET(req: Request) {
  const conn = await connectionForAgentKey(req);
  if (!conn) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const [contacts, allow] = await Promise.all([
    prisma.landlordContact.findMany({ where: { candidate: { userId: conn.userId, archivedAt: null } }, include: { candidate: { include: { apartment: true } } } }),
    prisma.chatAllowlist.findMany({ where: { connectionId: conn.id, enabled: true } }),
  ]);
  const isClosed = (status: string) => TERMINAL_STATUSES.includes(status as CandidateStatus);
  const linkedIds = allow.map((a) => a.candidateId).filter((id): id is string => Boolean(id));
  const linked = linkedIds.length ? await prisma.candidate.findMany({ where: { id: { in: linkedIds } }, select: { id: true, status: true, archivedAt: true } }) : [];
  const readable = new Set(linked.filter((c) => !c.archivedAt && !isClosed(c.status)).map((c) => c.id));
  return NextResponse.json({
    contacts: contacts.map((c) => ({ phone: c.phoneE164, name: c.name, candidateId: c.candidateId, address: c.candidate.apartment.address, addedAt: c.candidate.createdAt.toISOString(), closed: isClosed(c.candidate.status) })),
    approvedChatIds: allow.filter((a) => !a.candidateId || readable.has(a.candidateId)).map((a) => a.externalChatId),
  });
}
