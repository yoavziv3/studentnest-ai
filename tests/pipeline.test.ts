import { beforeAll, describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { runIngestion } = await import("@/lib/ingestion/pipeline");
const { MockProvider } = await import("@/lib/integrations/mock");

const USER = "user-demo";
async function conn(provider: string) {
  return prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider } } });
}
async function ingest(file: string) {
  const isWa = file.includes("whatsapp");
  const c = await conn(isWa ? "mock_whatsapp" : "mock_gmail");
  const provider = new MockProvider(isWa ? "mock_whatsapp" : "mock_gmail", isWa ? "whatsapp" : "email", [file]);
  return runIngestion({ userId: USER, connectionId: c.id, trigger: "test", provider, ignoreCursor: true });
}

describe("ingestion pipeline (MOCK mode)", () => {
  beforeAll(async () => {
    expect(process.env.ANTHROPIC_API_KEY || "").toBe("");
  });

  it("run 1: viewing proposal is auto-applied as VIEWING_PROPOSED (never confirmed) with a task", async () => {
    const s = await ingest("fixtures/whatsapp/run-1-viewing-proposal.json");
    expect(s.mode).toBe("mock");
    expect(s.inputCount).toBe(2);
    expect(s.failures).toHaveLength(0);
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-001" }, include: { tasks: true, auditEvents: true } });
    expect(c.status).toBe("VIEWING_PROPOSED");
    expect(c.viewingConfirmed).toBe(false);
    expect(c.viewingAt?.toISOString()).toBe("2026-11-24T15:00:00.000Z");
    expect(c.tasks.filter((t) => t.source === "ai")).toHaveLength(1);
    expect(c.auditEvents.some((e) => e.type === "status_change" && e.actor === "ai")).toBe(true);
  });

  it("run 1 again: duplicates are skipped and nothing is repeated", async () => {
    const before = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-001" }, include: { tasks: true, auditEvents: true } });
    const s = await ingest("fixtures/whatsapp/run-1-viewing-proposal.json");
    expect(s.skippedCount).toBe(2);
    expect(s.outputCount).toBe(0);
    const after = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-001" }, include: { tasks: true, auditEvents: true } });
    expect(after.tasks).toHaveLength(before.tasks.length);
    expect(after.auditEvents).toHaveLength(before.auditEvents.length);
    expect(await prisma.message.count()).toBe(2);
  });

  it("run 2: 'unavailable' moves the card automatically (auditable, revertible)", async () => {
    await ingest("fixtures/whatsapp/run-2-unavailable.json");
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-003" }, include: { proposals: true, auditEvents: true } });
    expect(c.status).toBe("UNAVAILABLE");
    expect(c.proposals.some((p) => p.kind === "status" && p.state === "auto_applied")).toBe(true);
    expect(c.auditEvents.some((e) => e.type === "status_change" && e.actor === "ai")).toBe(true);
  });

  it("run 3: unknown sender never updates an arbitrary apartment; explicit confirmation needs approval", async () => {
    const snapshot = await prisma.candidate.findMany({ select: { id: true, status: true, viewingAt: true } });
    await ingest("fixtures/whatsapp/run-3-ambiguous-and-confirmation.json");
    const unknown = await prisma.conversation.findUniqueOrThrow({ where: { userId_provider_externalChatId: { userId: "user-demo", provider: "mock_whatsapp", externalChatId: "wa-chat-unknown-0599" } } });
    expect(unknown.candidateId).toBeNull();
    expect(unknown.needsReview).toBe(true);
    const notif = await prisma.notification.findFirst({ where: { title: { contains: "לא משויכת" } } });
    expect(notif).toBeTruthy();
    // Dana's explicit confirmation moves the card to VIEWING_CONFIRMED and marks the viewing confirmed
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-001" } });
    expect(c.status).toBe("VIEWING_CONFIRMED");
    expect(c.viewingConfirmed).toBe(true);
    // No other candidate changed because of the unknown sender
    for (const s of snapshot) {
      if (s.id === "cand-001") continue;
      const now = await prisma.candidate.findUniqueOrThrow({ where: { id: s.id } });
      expect(now.status).toBe(s.status);
    }
  });

  it("run 4: contract e-mail -> CONTRACT_RECEIVED automatically + tasks", async () => {
    const s = await ingest("fixtures/gmail/run-4-contract-email.json");
    expect(s.failures).toHaveLength(0);
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-002" }, include: { tasks: true } });
    expect(c.status).toBe("CONTRACT_RECEIVED");
    expect(c.tasks.filter((t) => t.source === "ai")).toHaveLength(2);
  });

  it("outbound messages mark CONTACTED", async () => {
    const { MockProvider } = await import("@/lib/integrations/mock");
    // simulate via push-style fixture: an outbound message to Avi (cand-004, SAVED)
    const { PushProvider } = await import("@/lib/integrations/push");
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "mock_whatsapp" } } });
    await prisma.chatAllowlist.create({ data: { connectionId: conn.id, externalChatId: "972535550004@s.whatsapp.net", label: "אבי פרץ" } });
    const provider = new PushProvider({ agent: "t", chats: [], messages: [{ externalChatId: "972535550004@s.whatsapp.net", chatTitle: "אבי פרץ", counterpartPhone: "+972535550004", externalId: "out-1", direction: "outbound", senderLabel: "אני", body: "היי אבי, הדירה במצדה 27 זמינה?", sentAt: "2026-11-20T10:00:00+02:00" }] });
    await runIngestion({ userId: USER, connectionId: conn.id, trigger: "test", provider, ignoreCursor: true });
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" } });
    expect(c.status).toBe("WAITING_RESPONSE"); // outbound → CONTACTED, then >12h of silence → WAITING_RESPONSE
    void MockProvider;
  });

  const AVI = { externalChatId: "972535550004@s.whatsapp.net", chatTitle: "אבי פרץ", counterpartPhone: "+972535550004" };
  async function pushAvi(messages: { externalId: string; direction: "inbound" | "outbound"; body: string; sentAt: string }[]) {
    const { PushProvider } = await import("@/lib/integrations/push");
    const c = await conn("mock_whatsapp");
    const provider = new PushProvider({ agent: "t", chats: [], messages: messages.map((m) => ({ ...AVI, senderLabel: m.direction === "outbound" ? "אני" : "אבי פרץ", ...m })) });
    return runIngestion({ userId: USER, connectionId: c.id, trigger: "test", provider, ignoreCursor: true });
  }

  it("a viewing the student proposes moves the card to VIEWING_PROPOSED; the landlord's yes confirms it", async () => {
    await pushAvi([{ externalId: "wa-msg-5001", direction: "outbound", body: "רציתי לשאול אם אפשר לקבוע סיור ב9.12 בשעה 18:30?", sentAt: "2026-12-02T14:49:00+02:00" }]);
    let c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { tasks: true } });
    expect(c.status).toBe("VIEWING_PROPOSED");
    expect(c.viewingAt?.toISOString()).toBe("2026-12-09T16:30:00.000Z");
    expect(c.viewingConfirmed).toBe(false);
    expect(c.tasks.filter((t) => t.source === "ai")).toHaveLength(0); // no task about what the student just wrote

    await pushAvi([{ externalId: "wa-msg-5002", direction: "inbound", body: "כן", sentAt: "2026-12-02T14:50:00+02:00" }]);
    c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { tasks: true } });
    expect(c.status).toBe("VIEWING_CONFIRMED");
    expect(c.viewingConfirmed).toBe(true);
    expect(c.viewingAt?.toISOString()).toBe("2026-12-09T16:30:00.000Z");
  });

  it("the student's own confirmation of a time the landlord proposed moves the card to VIEWING_CONFIRMED", async () => {
    await prisma.candidate.update({ where: { id: "cand-004" }, data: { status: "VIEWING_PROPOSED", viewingAt: new Date("2026-12-08T19:30:00+02:00"), viewingConfirmed: false } });
    await pushAvi([{ externalId: "wa-msg-5101", direction: "outbound", body: "היי, קבענו", sentAt: "2026-12-02T15:00:00+02:00" }]);
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { tasks: true, auditEvents: true } });
    expect(c.status).toBe("VIEWING_CONFIRMED");
    expect(c.viewingConfirmed).toBe(true);
    expect(c.viewingAt?.toISOString()).toBe("2026-12-08T17:30:00.000Z");
    expect(c.tasks.some((t) => t.title.includes("להגיע לסיור"))).toBe(true);
    expect(c.auditEvents.some((e) => e.type === "status_change" && e.actor === "ai")).toBe(true);
  });

  it("the student's other messages never move the card, change fields or add tasks", async () => {
    const before = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { tasks: true, proposals: true } });
    const s = await pushAvi([{ externalId: "wa-msg-5201", direction: "outbound", body: "יש חניה בבניין? ראיתי דירה אחרת ב-2000", sentAt: "2026-12-02T15:05:00+02:00" }]);
    expect(s.failures).toHaveLength(0);
    const after = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { tasks: true, proposals: true } });
    expect(after.status).toBe(before.status);
    expect(after.tasks).toHaveLength(before.tasks.length);
    expect(after.proposals).toHaveLength(before.proposals.length);
  });

  it("the landlord's explicit word that the contract was signed closes the card as SIGNED; walking away still waits for approval", async () => {
    await prisma.candidate.update({ where: { id: "cand-004" }, data: { status: "NEGOTIATING" } });
    await pushAvi([{ externalId: "wa-msg-5301", direction: "inbound", body: "אני חושב שעדיף שתוותר על הדירה", sentAt: "2026-12-02T15:08:00+02:00" }]);
    let c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { proposals: true } });
    expect(c.status).toBe("NEGOTIATING");
    expect(c.proposals.some((p) => p.state === "pending" && p.payload.includes("REJECTED"))).toBe(true);

    await pushAvi([{ externalId: "wa-msg-5302", direction: "inbound", body: "החתימה התקבלה והדירה שלך", sentAt: "2026-12-02T15:10:00+02:00" }]);
    c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { proposals: true } });
    expect(c.status).toBe("SIGNED");
    expect(c.proposals.some((p) => p.state === "auto_applied" && p.payload.includes("SIGNED"))).toBe(true);
  });

  it("a closed card (signed / rejected / unavailable) is no longer stored or analyzed, from either side", async () => {
    for (const status of ["SIGNED", "REJECTED", "UNAVAILABLE"]) {
      await prisma.candidate.update({ where: { id: "cand-004" }, data: { status } });
      const runs = await prisma.analysisRun.count();
      const s = await pushAvi([{ externalId: `closed-${status}`, direction: status === "REJECTED" ? "outbound" : "inbound", body: "אפשר לבוא לסיור מחר ב-17:00?", sentAt: "2026-12-03T10:00:00+02:00" }]);
      expect(s.failures).toHaveLength(0);
      expect(s.skippedCount).toBe(1);
      expect(await prisma.analysisRun.count()).toBe(runs);
      expect(await prisma.message.count({ where: { externalId: `closed-${status}` } })).toBe(0); // not kept
      expect((await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" } })).status).toBe(status);
    }
  });

  it("records every analysis with model + prompt version and an ingestion run log", async () => {
    const runs = await prisma.ingestionRun.findMany();
    expect(runs.length).toBeGreaterThanOrEqual(5);
    for (const r of runs) expect(r.endedAt).toBeTruthy();
    const a = await prisma.analysisRun.findMany();
    expect(a.every((x) => x.promptVersion && x.modelVersion && x.mode === "mock")).toBe(true);
  });
});
