import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { connectionForAgentKey } from "@/lib/ingestion/agent-auth";

/**
 * GET /api/agent/contacts — landlord contacts of the agent's user (phone E.164 + name + apartment),
 * plus explicitly approved chat ids. `addedAt` is when the apartment was added: the agent sends only messages from then on. The Mac agent uses this to find the right WhatsApp chats itself.
 * Auth: `Authorization: Bearer sna_…`.
 */
export async function GET(req: Request) {
  const conn = await connectionForAgentKey(req);
  if (!conn) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const [contacts, allow] = await Promise.all([
    prisma.landlordContact.findMany({ where: { candidate: { userId: conn.userId, archivedAt: null } }, include: { candidate: { include: { apartment: true } } } }),
    prisma.chatAllowlist.findMany({ where: { connectionId: conn.id, enabled: true } }),
  ]);
  return NextResponse.json({
    contacts: contacts.map((c) => ({ phone: c.phoneE164, name: c.name, candidateId: c.candidateId, address: c.candidate.apartment.address, addedAt: c.candidate.createdAt.toISOString() })),
    approvedChatIds: allow.map((a) => a.externalChatId),
  });
}
