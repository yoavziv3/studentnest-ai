import { prisma } from "@/lib/db";
import { withUser } from "../../../_lib";

/** GET /api/candidates/:id/chat — the conversation(s) with the landlord for the chat drawer. */
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return withUser(async (userId) => {
    const c = await prisma.candidate.findFirst({ where: { id, userId }, include: { contacts: true, conversations: { include: { messages: { orderBy: { sentAt: "asc" } } } } } });
    if (!c) throw new Error("not found");
    const messages = c.conversations.flatMap((cv) => cv.messages.map((m) => ({ id: m.id, direction: m.direction, sender: m.senderLabel, body: m.body, sentAt: m.sentAt.toISOString(), provider: cv.provider }))).sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
    return { phone: c.contacts[0]?.phoneE164 ?? null, landlord: c.contacts[0]?.name ?? null, messages };
  });
}
