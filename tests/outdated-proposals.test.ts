import { beforeEach, describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { runIngestion } = await import("@/lib/ingestion/pipeline");
const { PushProvider } = await import("@/lib/integrations/push");
const { autoApproveChats } = await import("@/lib/ingestion/agent-auth");
const { changeStatus, closeOutdatedProposals, resolveProposal } = await import("@/lib/crm/service");
const { historyLineHe, messageLogHe } = await import("@/lib/ingestion/labels");
const { durationHe } = await import("@/lib/utils");

const USER = "user-demo";
const CARD = "cand-004";
const AVI = "avi.peretz@example.com";
const TUESDAY = "2026-11-24T17:00:00+02:00";
let n = 0;

async function message(direction: "inbound" | "outbound", x: Record<string, unknown>) {
  const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "make" } } });
  await autoApproveChats(USER, conn.id, [{ externalChatId: AVI, title: "אבי פרץ", counterpartEmail: AVI }]);
  const extraction = { summary_he: "סיכום", detected_intent: "OTHER", proposed_status: null, facts: [], next_actions: [], confidence: 0.9, needs_human_review: false, review_reason_he: null, ...x };
  const payload = { agent: "make/test", chats: [], messages: [{ externalChatId: AVI, chatTitle: "אבי פרץ", counterpartEmail: AVI, externalId: `outdated-${++n}`, direction, senderLabel: direction === "inbound" ? "אבי פרץ" : "אני", body: "יום שלישי בשעה 17:00", sentAt: new Date(Date.now() - 3600_000 + n * 1000).toISOString(), extraction, extractedBy: "make/test" }] };
  const s = await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(payload as never, "make", "email"), ignoreCursor: true });
  expect(s.failures).toHaveLength(0);
}
const card = () => prisma.candidate.findUniqueOrThrow({ where: { id: CARD }, include: { proposals: { orderBy: { createdAt: "asc" } }, auditEvents: true, apartment: true } });
const waiting = async () => (await card()).proposals.filter((p) => p.state === "pending").map((p) => { const x = JSON.parse(p.payload); return x.to ?? x.field; });

const RENT = { field: "monthly_rent", value: "3200", evidence_quote: "3,200" };
const VISIT = { field: "viewing_time", value: TUESDAY, evidence_quote: "יום שלישי" };

describe("AI proposals the card has already moved past", () => {
  beforeEach(async () => {
    await prisma.proposal.deleteMany({ where: { candidateId: CARD } });
    const c = await prisma.candidate.update({ where: { id: CARD }, data: { status: "CONTACTED", viewingAt: null, viewingConfirmed: false } });
    await prisma.apartment.update({ where: { id: c.apartmentId }, data: { monthlyRent: 2600 } });
  });

  it("an unsure viewing offer closes once the viewing is confirmed; the price gap still waits", async () => {
    await message("inbound", { detected_intent: "VIEWING_PROPOSAL", proposed_status: "VIEWING_PROPOSED", confidence: 0.7, facts: [VISIT, RENT] });
    expect((await waiting()).sort()).toEqual(["VIEWING_PROPOSED", "monthly_rent", "viewing_time"]);
    await message("outbound", { detected_intent: "VIEWING_CONFIRMATION", proposed_status: "VIEWING_CONFIRMED", confidence: 0.95, facts: [VISIT] });
    const c = await card();
    expect(c.status).toBe("VIEWING_CONFIRMED");
    expect(await waiting()).toEqual(["monthly_rent"]);
    expect(c.proposals.filter((p) => p.state === "superseded" && p.resolvedAt)).toHaveLength(2);
    expect(c.auditEvents.filter((e) => e.summary.startsWith("הצעת AI נסגרה כי כבר אינה רלוונטית")).length).toBeGreaterThanOrEqual(2);
  });

  it("on a card that is already confirmed, a move back closes when a clear message confirms the stage again", async () => {
    await prisma.candidate.update({ where: { id: CARD }, data: { status: "VIEWING_CONFIRMED", viewingAt: new Date(TUESDAY), viewingConfirmed: true } });
    await message("inbound", { detected_intent: "VIEWING_PROPOSAL", proposed_status: "VIEWING_PROPOSED", confidence: 0.7 });
    expect(await waiting()).toEqual(["VIEWING_PROPOSED"]);
    await message("inbound", { detected_intent: "VIEWING_CONFIRMATION", proposed_status: "VIEWING_CONFIRMED", confidence: 0.6 });
    expect(await waiting()).toEqual(["VIEWING_PROPOSED"]); // an unsure reading settles nothing
    await message("outbound", { detected_intent: "VIEWING_CONFIRMATION", proposed_status: "VIEWING_CONFIRMED", confidence: 0.95 });
    expect(await waiting()).toEqual([]);
    expect((await card()).status).toBe("VIEWING_CONFIRMED");
  });

  it("a cancellation and a rejection keep waiting for the student", async () => {
    await prisma.candidate.update({ where: { id: CARD }, data: { status: "VIEWING_CONFIRMED", viewingAt: new Date(TUESDAY), viewingConfirmed: true } });
    await message("inbound", { detected_intent: "VIEWING_CANCELLED", proposed_status: null });
    await message("inbound", { detected_intent: "OTHER", proposed_status: "REJECTED" });
    await message("inbound", { detected_intent: "QUESTION", proposed_status: null });
    await message("inbound", { detected_intent: "VIEWING_CANCELLED", proposed_status: "VIEWING_CONFIRMED" });
    expect(await waiting()).toEqual(["CONTACTED", "REJECTED"]);
    await changeStatus({ userId: USER, candidateId: CARD, to: "NEGOTIATING", actor: "user" });
    expect(await waiting()).toEqual(["REJECTED"]); // the card moved on, giving up on it is still the student's call
  });

  it("an approved proposal is recorded as approved, and its duplicate closes", async () => {
    await message("inbound", { facts: [RENT] });
    await message("inbound", { facts: [RENT] });
    const [first, second] = (await card()).proposals;
    await resolveProposal({ userId: USER, proposalId: first.id, approve: true });
    const c = await card();
    expect(c.apartment.monthlyRent).toBe(3200);
    expect(c.proposals.find((p) => p.id === first.id)?.state).toBe("approved");
    expect(c.proposals.find((p) => p.id === second.id)?.state).toBe("superseded");
  });

  it("approving a stage marks that proposal approved, not outdated", async () => {
    await message("inbound", { detected_intent: "VIEWING_PROPOSAL", proposed_status: "VIEWING_PROPOSED", confidence: 0.7 });
    const [p] = (await card()).proposals;
    await resolveProposal({ userId: USER, proposalId: p.id, approve: true });
    const c = await card();
    expect(c.status).toBe("VIEWING_PROPOSED");
    expect(c.proposals[0].state).toBe("approved");
    expect(await closeOutdatedProposals(CARD)).toBe(0);
  });
});

describe("Hebrew wording on screen", () => {
  it("history lines name the channel in Hebrew, old ones included", () => {
    expect(messageLogHe("inbound", "whatsapp", "דנה לוי")).toBe("התקבלה הודעה בוואטסאפ מאת דנה לוי");
    expect(historyLineHe("התקבלה הודעה (whatsapp) מ-דנה לוי")).toBe("התקבלה הודעה בוואטסאפ מאת דנה לוי");
    expect(historyLineHe("נשלחה הודעה (email) מ-אני")).toBe("נשלחה הודעה במייל");
    expect(historyLineHe("שכר הדירה עודכן ל-3200 (אישור הצעת AI)")).toBe("שכר הדירה עודכן ל-₪3,200 (אישור הצעת AI)");
    expect(historyLineHe("שכר הדירה עודכן ל-₪3,200 (אישור הצעת AI)")).toBe("שכר הדירה עודכן ל-₪3,200 (אישור הצעת AI)");
    expect(historyLineHe("הדירה נוספה למעקב")).toBe("הדירה נוספה למעקב");
  });
  it("run times are in seconds", () => {
    expect([57801, 1000, 120].map(durationHe)).toEqual(["58 שניות", "שנייה", "פחות משנייה"]);
  });
});
