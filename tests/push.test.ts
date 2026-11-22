import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { runIngestion } = await import("@/lib/ingestion/pipeline");
const { PushProvider, PushPayloadSchema } = await import("@/lib/integrations/push");
const { newAgentKey, keyRef } = await import("@/lib/integrations/agent-key");

const USER = "user-demo";
const DANA = "972505550001@s.whatsapp.net";
const payload = {
  agent: "mac-whatsapp-agent/test",
  chats: [{ externalChatId: DANA, title: "דנה לוי", counterpartPhone: "+972505550001" }, { externalChatId: "111@s.whatsapp.net", title: "לא מאושר", counterpartPhone: "+972111" }],
  messages: [
    { externalChatId: DANA, chatTitle: "דנה לוי", counterpartPhone: "+972505550001", externalId: "3EB0AAA1", direction: "outbound" as const, senderLabel: "אני", body: "היי דנה, הדירה זמינה?", sentAt: "2026-11-20T09:12:00+02:00" },
    { externalChatId: DANA, chatTitle: "דנה לוי", counterpartPhone: "+972505550001", externalId: "wa-msg-1002", direction: "inbound" as const, senderLabel: "דנה לוי", body: "היי! כן, הדירה עדיין זמינה. אפשר לבוא לסיור ביום שלישי הקרוב ב-17:00?", sentAt: "2026-11-20T10:03:00+02:00" },
    { externalChatId: "111@s.whatsapp.net", chatTitle: "לא מאושר", counterpartPhone: "+972111", externalId: "3EB0BBB2", direction: "inbound" as const, senderLabel: "מישהו", body: "הודעה שלא אמורה להיקלט", sentAt: "2026-11-20T11:00:00+02:00" },
  ],
};

describe("push ingestion (Mac agent webhook path)", () => {
  it("validates the payload contract", () => {
    expect(PushPayloadSchema.safeParse(payload).success).toBe(true);
    expect(PushPayloadSchema.safeParse({ ...payload, messages: [{ ...payload.messages[0], sentAt: "yesterday" }] }).success).toBe(false);
  });

  it("agent keys are stored as hashes and resolve the connection", async () => {
    const key = newAgentKey();
    expect(key.startsWith("sna_")).toBe(true);
    const ref = await keyRef(key);
    expect(ref.startsWith("hash:")).toBe(true);
    expect(ref).not.toContain(key.slice(4));
    await prisma.connection.update({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } }, data: { secretRef: ref } });
    const found = await prisma.connection.findFirst({ where: { provider: "mac_whatsapp", secretRef: await keyRef(key) } });
    expect(found?.userId).toBe(USER);
  });

  it("processes only allowlisted chats, links by phone, and reports the rest", async () => {
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } } });
    await prisma.chatAllowlist.create({ data: { connectionId: conn.id, externalChatId: DANA, label: "דנה לוי" } });
    const provider = new PushProvider(payload);
    const s = await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider, ignoreCursor: true });
    expect(s.inputCount).toBe(2);
    expect(s.outputCount).toBe(2);
    expect(provider.notAllowlisted).toEqual(["111@s.whatsapp.net"]);
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-001" } });
    expect(c.status).toBe("VIEWING_PROPOSED");
    expect(await prisma.message.count({ where: { provider: "mac_whatsapp" } })).toBe(2);
    // same batch again (agent restarted with no state): nothing duplicated
    const again = await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(payload), ignoreCursor: true });
    expect(again.skippedCount).toBe(2);
    expect(await prisma.message.count({ where: { provider: "mac_whatsapp" } })).toBe(2);
  });
});
