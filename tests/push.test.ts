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

describe("auto-approval from CRM contacts", () => {
  it("approves chats whose phone or name matches a landlord contact the user entered", async () => {
    const { autoApproveChats } = await import("@/lib/ingestion/agent-auth");
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } } });
    const n = await autoApproveChats(USER, conn.id, [
      { externalChatId: "972525550002@s.whatsapp.net", title: "יוסי", counterpartPhone: "+972525550002" }, // phone match → cand-002
      { externalChatId: "555@lid", title: "מיכל אברהם", counterpartPhone: null },                       // name match (lid chat) → cand-003
      { externalChatId: "777@s.whatsapp.net", title: "מישהו אחר", counterpartPhone: "+972777" },        // no match
    ]);
    expect(n).toBe(2);
    const rows = await prisma.chatAllowlist.findMany({ where: { connectionId: conn.id } });
    expect(rows.find((r) => r.externalChatId === "972525550002@s.whatsapp.net")?.candidateId).toBe("cand-002");
    expect(rows.find((r) => r.externalChatId === "555@lid")?.candidateId).toBe("cand-003");
    expect(rows.find((r) => r.externalChatId === "777@s.whatsapp.net")).toBeUndefined();
  });
});

describe("Make path: pre-computed extraction + email auto-approval", () => {
  const YOSSI = "yossi.cohen@example.com";
  const extraction = {
    summary_he: "יוסי הציע סיור ביום חמישי בשעה 18:00.",
    detected_intent: "VIEWING_PROPOSAL",
    proposed_status: "VIEWING_PROPOSED",
    facts: [{ field: "viewing_time", value: "2026-11-26T18:00:00+02:00", evidence_quote: "אפשר לבוא ביום חמישי ב-18:00" }],
    next_actions: [{ title_he: "לאשר ליוסי את מועד הסיור", due_at: null }],
    confidence: 0.9,
    needs_human_review: false,
    review_reason_he: null,
  };
  const mk = (extra: Record<string, unknown> = {}) => ({
    agent: "make/test",
    chats: [],
    messages: [{ externalChatId: YOSSI, chatTitle: "יוסי כהן", counterpartEmail: YOSSI, externalId: "make-gmail-1", direction: "inbound" as const, senderLabel: "יוסי כהן", subject: "סיור בדירה", body: "אפשר לבוא ביום חמישי ב-18:00?", sentAt: "2026-11-22T12:00:00+02:00", ...extra }],
  });

  it("matches the landlord by e-mail, uses the validated extraction, and records the analyzer as external", async () => {
    const { autoApproveChats } = await import("@/lib/ingestion/agent-auth");
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "make" } } });
    expect(await autoApproveChats(USER, conn.id, [{ externalChatId: YOSSI, title: "יוסי כהן", counterpartEmail: YOSSI }])).toBe(1);
    const payload = mk({ extraction, extractedBy: "make/test-model" });
    const provider = new PushProvider(payload, "make", "email");
    const s = await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider, ignoreCursor: true });
    expect(s.failures).toHaveLength(0);
    // cand-002 is already NEGOTIATING: a backward move is proposed, never applied automatically
    const c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-002" }, include: { proposals: { where: { state: "pending" } } } });
    expect(c.status).toBe("NEGOTIATING");
    expect(c.proposals.some((p) => JSON.parse(p.payload).to === "VIEWING_PROPOSED")).toBe(true);
    const run = await prisma.analysisRun.findFirstOrThrow({ where: { message: { externalId: "make-gmail-1" } } });
    expect(run.mode).toBe("external");
    expect(run.modelVersion).toBe("make/test-model");
    expect(run.validated).toBe(true);
  });

  it("an invalid extraction never reaches the CRM: the site analyzer takes over", async () => {
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "make" } } });
    const payload = mk({ externalId: "make-gmail-2", extraction: { summary_he: "x", detected_intent: "NOT_AN_INTENT" }, extractedBy: "make/broken" });
    const s = await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(payload, "make", "email"), ignoreCursor: true });
    expect(s.log.some((l) => l.detail.includes("failed validation"))).toBe(true);
    const run = await prisma.analysisRun.findFirstOrThrow({ where: { message: { externalId: "make-gmail-2" } } });
    expect(run.mode).toBe("mock");
  });

  it("accepts the model answer as text (code fence included), which is what Make's AI module returns", async () => {
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "make" } } });
    const text = "```json\n" + JSON.stringify({ ...extraction, proposed_status: null, detected_intent: "QUESTION" }) + "\n```";
    const payload = mk({ externalId: "make-gmail-3", extraction: text, extractedBy: "make/text-answer" });
    const s = await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(payload, "make", "email"), ignoreCursor: true });
    expect(s.failures).toHaveLength(0);
    const run = await prisma.analysisRun.findFirstOrThrow({ where: { message: { externalId: "make-gmail-3" } } });
    expect(run.mode).toBe("external");
    expect(run.validated).toBe(true);
  });

  it("a cancelled viewing is proposed as a move back, and approving it clears the viewing time", async () => {
    const { autoApproveChats } = await import("@/lib/ingestion/agent-auth");
    const { resolveProposal } = await import("@/lib/crm/service");
    const AVI = "avi.peretz@example.com";
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "make" } } });
    await autoApproveChats(USER, conn.id, [{ externalChatId: AVI, title: "אבי פרץ", counterpartEmail: AVI }]);
    await prisma.candidate.update({ where: { id: "cand-004" }, data: { status: "VIEWING_CONFIRMED", viewingAt: new Date("2026-12-03T17:30:00+02:00"), viewingConfirmed: true } });
    const cancel = { ...extraction, summary_he: "אבי מבטל את הסיור.", detected_intent: "VIEWING_CANCELLED", proposed_status: null, facts: [{ field: "viewing_time", value: "יום חמישי", evidence_quote: "הסיור שקבענו ליום חמישי" }], next_actions: [{ title_he: "לתאם מועד חדש", due_at: null }] };
    const msg = (id: string, x: unknown) => ({ agent: "make/test", chats: [], messages: [{ externalChatId: AVI, chatTitle: "אבי פרץ", counterpartEmail: AVI, externalId: id, direction: "inbound" as const, senderLabel: "אבי פרץ", body: "מצטער, חייב לבטל את הסיור.", sentAt: new Date(Date.now() - 60_000).toISOString(), extraction: x, extractedBy: "make/test-model" }] });
    await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(msg("cancel-1", cancel), "make", "email"), ignoreCursor: true });

    // nothing moves without the student's approval, but the cancellation is no longer silent
    let c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { proposals: { where: { state: "pending", kind: "status" } }, tasks: true } });
    expect(c.status).toBe("VIEWING_CONFIRMED");
    const back = c.proposals.filter((p) => JSON.parse(p.payload).to === "CONTACTED");
    expect(back).toHaveLength(1);
    expect(c.tasks.some((t) => t.title === "לתאם מועד חדש")).toBe(true);
    // the day named in the cancellation is not offered as a new viewing time
    expect(await prisma.proposal.count({ where: { candidateId: "cand-004", kind: "field", state: "pending", payload: { contains: "יום חמישי" } } })).toBe(0);

    // a second cancellation message does not pile up a second proposal
    await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(msg("cancel-2", cancel), "make", "email"), ignoreCursor: true });
    expect(await prisma.proposal.count({ where: { candidateId: "cand-004", state: "pending", kind: "status" } })).toBe(1);

    await resolveProposal({ userId: USER, proposalId: back[0].id, approve: true });
    c = await prisma.candidate.findUniqueOrThrow({ where: { id: "cand-004" }, include: { proposals: true, tasks: true } });
    expect(c.status).toBe("CONTACTED");
    expect(c.viewingAt).toBeNull();
    expect(c.viewingConfirmed).toBe(false);
  });

  it("a low-confidence reading adds no tasks", async () => {
    const AVI = "avi.peretz@example.com";
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "make" } } });
    const unsure = { ...extraction, summary_he: "אגודל בלבד.", detected_intent: "OTHER", proposed_status: null, facts: [], confidence: 0.4, needs_human_review: true, review_reason_he: "אין תוכן", next_actions: [{ title_he: "משימה מניחוש", due_at: null }] };
    const payload = { agent: "make/test", chats: [], messages: [{ externalChatId: AVI, chatTitle: "אבי פרץ", counterpartEmail: AVI, externalId: "thumb-1", direction: "inbound" as const, senderLabel: "אבי פרץ", body: "👍", sentAt: new Date(Date.now() - 30_000).toISOString(), extraction: unsure, extractedBy: "make/test-model" }] };
    const s = await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(payload, "make", "email"), ignoreCursor: true });
    expect(s.log.some((l) => l.detail.includes("skipped 1 suggested task"))).toBe(true);
    expect(await prisma.task.count({ where: { candidateId: "cand-004", title: "משימה מניחוש" } })).toBe(0);
  });

  it("text that is not JSON falls back to the site analyzer, and `chats` may be omitted", async () => {
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "make" } } });
    const { chats: _omit, ...noChats } = mk({ externalId: "make-gmail-4", extraction: "sorry, I cannot help with that", extractedBy: "make/refusal" });
    void _omit;
    const parsed = PushPayloadSchema.parse(noChats);
    expect(parsed.chats).toEqual([]);
    await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(parsed, "make", "email"), ignoreCursor: true });
    const run = await prisma.analysisRun.findFirstOrThrow({ where: { message: { externalId: "make-gmail-4" } } });
    expect(run.mode).toBe("mock");
  });
});
