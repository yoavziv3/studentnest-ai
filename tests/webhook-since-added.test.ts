import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
process.env.GEOCODING = "off";
const { prisma } = await import("@/lib/db");
const { newAgentKey, keyRef } = await import("@/lib/integrations/agent-key");
const { POST } = await import("@/app/api/ingest/webhook/route");
const { GET } = await import("@/app/api/agent/contacts/route");

const USER = "user-demo";
const CHAT = "180000000000001@lid"; // WhatsApp privacy id: no phone in the chat id itself
const PHONE = "+972547770002";

describe("WhatsApp chats are read only from the moment the apartment was added", () => {
  it("tells the agent when each apartment was added, and drops earlier messages even if an agent sends them", async () => {
    const key = newAgentKey();
    await prisma.connection.update({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } }, data: { secretRef: await keyRef(key) } });
    const apt = await prisma.apartment.create({ data: { address: "רחוב הכלל 1" } });
    const cand = await prisma.candidate.create({ data: { userId: USER, apartmentId: apt.id, status: "SAVED", contacts: { create: { name: "חברה מהלימודים", phoneE164: PHONE } } } });
    const auth = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

    const contacts = await (await GET(new Request("http://x/api/agent/contacts", { headers: auth }))).json();
    expect(contacts.contacts.find((c: { phone: string }) => c.phone === PHONE).addedAt).toBe(cand.createdAt.toISOString());

    const at = (ms: number) => new Date(cand.createdAt.getTime() + ms).toISOString();
    const msg = (id: string, sentAt: string, body: string) => ({ externalChatId: CHAT, chatTitle: "חברה מהלימודים", counterpartPhone: PHONE, externalId: id, direction: "outbound" as const, senderLabel: "אני", body, sentAt });
    const res = await POST(new Request("http://x/api/ingest/webhook", {
      method: "POST", headers: auth,
      body: JSON.stringify({ agent: "old-agent/0.9", chats: [{ externalChatId: CHAT, title: "חברה מהלימודים", counterpartPhone: PHONE }], messages: [
        msg("old-1", at(-30 * 86400_000), "הודעה אישית מלפני חודש"),
        msg("old-2", at(-60_000), "הודעה אישית מלפני דקה"),
        msg("new-1", at(60_000), "היי, הדירה עדיין פנויה?"),
      ] }),
    }));
    const out = await res.json();
    expect(res.status).toBe(200);
    expect(out).toMatchObject({ inputCount: 1, outputCount: 1, droppedBeforeAdded: 2 });
    const stored = await prisma.message.findMany({ where: { conversation: { externalChatId: CHAT } }, select: { externalId: true } });
    expect(stored.map((m) => m.externalId)).toEqual(["new-1"]);
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: cand.id } })).status).toBe("CONTACTED");
  });

  it("tells the agent not to read the chat of a closed card", async () => {
    const key = newAgentKey();
    const conn = await prisma.connection.update({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } }, data: { secretRef: await keyRef(key) } });
    const apt = await prisma.apartment.create({ data: { address: "רחוב הסגור 2" } });
    const phone = "+972547770003", chat = "180000000000002@lid";
    const cand = await prisma.candidate.create({ data: { userId: USER, apartmentId: apt.id, status: "CONTACTED", contacts: { create: { name: "בעל דירה שנסגרה", phoneE164: phone } } } });
    await prisma.chatAllowlist.create({ data: { connectionId: conn.id, externalChatId: chat, label: "בעל דירה שנסגרה", enabled: true, candidateId: cand.id } });
    const get = async () => (await GET(new Request("http://x/api/agent/contacts", { headers: { Authorization: `Bearer ${key}` } }))).json();

    let out = await get();
    expect(out.contacts.find((c: { phone: string }) => c.phone === phone).closed).toBe(false);
    expect(out.approvedChatIds).toContain(chat);

    await prisma.candidate.update({ where: { id: cand.id }, data: { status: "UNAVAILABLE" } });
    out = await get();
    expect(out.contacts.find((c: { phone: string }) => c.phone === phone).closed).toBe(true);
    expect(out.approvedChatIds).not.toContain(chat);
  });
});
