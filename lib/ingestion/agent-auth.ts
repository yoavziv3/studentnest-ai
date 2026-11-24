import { prisma } from "@/lib/db";
import { keyRef } from "@/lib/integrations/agent-key";

export const PUSH_PROVIDERS = ["mac_whatsapp", "make"] as const;

/** Resolve a push-agent bearer key to its connection (provider mac_whatsapp or make). */
export async function connectionForAgentKey(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!key.startsWith("sna_")) return null;
  return prisma.connection.findFirst({ where: { provider: { in: [...PUSH_PROVIDERS] }, secretRef: await keyRef(key) } });
}

/**
 * The user typed these landlord contacts into the CRM themselves, so chats with them are approved
 * automatically (explicit mapping to the candidate). Any other chat the agent reports stays
 * "discovered" until the user approves it on the Settings page.
 */
export async function autoApproveChats(userId: string, connectionId: string, chats: { externalChatId: string; title: string; counterpartPhone?: string | null; counterpartEmail?: string | null }[]) {
  const contacts = await prisma.landlordContact.findMany({ where: { candidate: { userId, archivedAt: null } }, select: { phoneE164: true, email: true, name: true, candidateId: true } });
  let approved = 0;
  for (const chat of chats) {
    const match = contacts.find((c) => (chat.counterpartPhone && c.phoneE164 === chat.counterpartPhone) || (chat.counterpartEmail && c.email && c.email.toLowerCase() === chat.counterpartEmail.toLowerCase()) || (c.name && c.name === chat.title));
    if (!match) continue;
    await prisma.chatAllowlist.upsert({
      where: { connectionId_externalChatId: { connectionId, externalChatId: chat.externalChatId } },
      update: { candidateId: match.candidateId },
      create: { connectionId, externalChatId: chat.externalChatId, label: chat.title, candidateId: match.candidateId, enabled: true },
    });
    approved++;
  }
  return approved;
}
