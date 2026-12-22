import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { runIngestion } = await import("@/lib/ingestion/pipeline");
const { MockProvider } = await import("@/lib/integrations/mock");

const FIRST = "user-demo";
const FILE = "fixtures/whatsapp/run-1-viewing-proposal.json";

async function ingest(userId: string) {
  const c = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId, provider: "mock_whatsapp" } } });
  return runIngestion({ userId, connectionId: c.id, trigger: "test", provider: new MockProvider("mock_whatsapp", "whatsapp", [FILE]), ignoreCursor: true });
}

describe("conversations and messages belong to one account", () => {
  it("a second account reading the same chat gets its own copy and never touches the first account's", async () => {
    const first = await ingest(FIRST);
    expect(first.outputCount).toBeGreaterThan(0);
    const firstMessages = await prisma.message.count({ where: { userId: FIRST } });
    const firstConvos = await prisma.conversation.findMany({ where: { userId: FIRST } });

    // the same chats approved in another account
    const second = await prisma.user.create({ data: { email: "second@example.test", name: "שני", passwordHash: "x" } });
    const conn = await prisma.connection.create({ data: { userId: second.id, provider: "mock_whatsapp", state: "demo" } });
    const approved = await prisma.chatAllowlist.findMany({ where: { connection: { userId: FIRST, provider: "mock_whatsapp" } } });
    for (const a of approved) await prisma.chatAllowlist.create({ data: { connectionId: conn.id, externalChatId: a.externalChatId, label: a.label } });

    const s = await ingest(second.id);
    expect(s.failures).toHaveLength(0);
    expect(s.skippedCount).toBe(0); // not treated as duplicates of the first account's messages
    expect(await prisma.message.count({ where: { userId: second.id } })).toBe(first.inputCount);

    // the first account is unchanged, and no row is shared
    expect(await prisma.message.count({ where: { userId: FIRST } })).toBe(firstMessages);
    const secondConvos = await prisma.conversation.findMany({ where: { userId: second.id } });
    expect(secondConvos.length).toBeGreaterThan(0);
    expect(secondConvos.some((c) => firstConvos.some((f) => f.id === c.id))).toBe(false);
    // the second account has no card for that landlord, so its copy waits for review and links to nothing of the first's
    expect(secondConvos.every((c) => c.candidateId === null && c.needsReview)).toBe(true);
    expect(await prisma.conversation.count({ where: { userId: "" } })).toBe(0);
    expect(await prisma.message.count({ where: { userId: "" } })).toBe(0);
  });

  it("the review queue of one account never lists another account's conversations", async () => {
    const mine = await prisma.conversation.findMany({ where: { userId: FIRST, candidateId: null, needsReview: true } });
    const all = await prisma.conversation.findMany({ where: { candidateId: null, needsReview: true } });
    expect(all.length).toBeGreaterThan(mine.length);
    expect(mine.every((c) => c.userId === FIRST)).toBe(true);
  });
});
