import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { hashPassword } = await import("@/lib/auth");
const { saveDraftText, setDraftSent, DRAFT_MAX_LENGTH } = await import("@/lib/listings/outreach-edit");
const { runIngestion } = await import("@/lib/ingestion/pipeline");
const { PushProvider } = await import("@/lib/integrations/push");

const USER = "user-demo";
const DRAFT = "שלום, אני מתעניין/ת בדירה שפרסמת. מתי אפשר להיכנס לדירה?";
let n = 0;
const makeLead = (over: { userId?: string; phone?: string | null; outreach?: object | null } = {}) => prisma.listingLead.create({
  data: {
    userId: over.userId ?? USER, dedupeKey: `addr:edit-test-${++n}`, address: `רחוב העריכה ${n}`, city: "באר שבע", monthlyRent: 2400, roomCount: 3,
    contactName: "דנה", contactPhone: over.phone === undefined ? "054-7770001" : over.phone,
    details: JSON.stringify(over.outreach === null ? {} : { outreach: over.outreach ?? { status: "draft_saved", at: "2026-12-20T10:00:00.000Z", score: 90, draft: DRAFT } }),
  },
});
const outreachOf = async (id: string) => JSON.parse((await prisma.listingLead.findUniqueOrThrow({ where: { id } })).details ?? "{}").outreach;

describe("rewording a draft", () => {
  it("keeps the student's wording next to the original, and restores the original on request", async () => {
    const lead = await makeLead();
    expect(await saveDraftText(USER, lead.id, "  היי דנה, הדירה עדיין פנויה?  ")).toEqual({ ok: true, edited: true });
    expect(await outreachOf(lead.id)).toMatchObject({ draft: DRAFT, edited: "היי דנה, הדירה עדיין פנויה?", status: "draft_saved", score: 90 });

    expect(await saveDraftText(USER, lead.id, "")).toEqual({ ok: true, edited: false });
    const back = await outreachOf(lead.id);
    expect(back.draft).toBe(DRAFT);
    expect(back).not.toHaveProperty("edited");
  });

  it("treats the original wording typed again as no edit", async () => {
    const lead = await makeLead();
    expect(await saveDraftText(USER, lead.id, DRAFT)).toEqual({ ok: true, edited: false });
    expect(await outreachOf(lead.id)).not.toHaveProperty("edited");
  });

  it("refuses a text that is too long, a listing without a draft, and another account's listing", async () => {
    const lead = await makeLead();
    expect(await saveDraftText(USER, lead.id, "א".repeat(DRAFT_MAX_LENGTH + 1))).toHaveProperty("error");
    const held = await makeLead({ outreach: { status: "address_review", at: "2026-12-20T10:00:00.000Z", score: 90 } });
    expect(await saveDraftText(USER, held.id, "טקסט")).toHaveProperty("error");
    const other = await prisma.user.create({ data: { email: "other-edit@example.com", name: "אחר", passwordHash: await hashPassword("another-password") } });
    expect(await saveDraftText(other.id, lead.id, "טקסט של מישהו אחר")).toEqual({ error: "המודעה לא נמצאה" });
    expect(await setDraftSent(other.id, lead.id, true)).toEqual({ error: "המודעה לא נמצאה" });
    expect(await outreachOf(lead.id)).not.toHaveProperty("edited");
  });
});

describe("marking a draft as sent", () => {
  it("puts the listing in tracking, moves the card to CONTACTED and carries the student's wording to the card", async () => {
    const lead = await makeLead();
    await saveDraftText(USER, lead.id, "היי דנה, אפשר לבוא לראות מחר?");
    const r = await setDraftSent(USER, lead.id, true);
    if ("error" in r) throw new Error(r.error);
    const after = await prisma.listingLead.findUniqueOrThrow({ where: { id: lead.id } });
    expect(after.state).toBe("added");
    expect(after.candidateId).toBe(r.candidateId);
    const cand = await prisma.candidate.findUniqueOrThrow({ where: { id: r.candidateId! } });
    expect(cand.status).toBe("CONTACTED");
    expect(cand.notes).toContain("היי דנה, אפשר לבוא לראות מחר?");
    const o = await outreachOf(lead.id);
    expect(Date.parse(o.sentAt)).toBeGreaterThan(Date.now() - 60_000);
    expect(o.edited).toBe("היי דנה, אפשר לבוא לראות מחר?");

    // a sent message is a record of what went out: it can no longer be reworded
    expect(await saveDraftText(USER, lead.id, "נוסח אחר")).toHaveProperty("error");
    // marking again changes nothing
    expect(await setDraftSent(USER, lead.id, true)).toEqual({ ok: true, candidateId: r.candidateId });
    expect((await outreachOf(lead.id)).sentAt).toBe(o.sentAt);
  });

  it("does not pull back a card that already moved on", async () => {
    const lead = await makeLead();
    const first = await setDraftSent(USER, lead.id, true);
    if ("error" in first) throw new Error(first.error);
    await prisma.candidate.update({ where: { id: first.candidateId! }, data: { status: "VIEWING_CONFIRMED" } });
    await setDraftSent(USER, lead.id, false);
    await setDraftSent(USER, lead.id, true);
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: first.candidateId! } })).status).toBe("VIEWING_CONFIRMED");
  });

  it("taking the mark back clears only the mark", async () => {
    const lead = await makeLead();
    const r = await setDraftSent(USER, lead.id, true);
    if ("error" in r) throw new Error(r.error);
    expect(await setDraftSent(USER, lead.id, false)).toEqual({ ok: true, candidateId: r.candidateId });
    expect(await outreachOf(lead.id)).not.toHaveProperty("sentAt");
    expect((await prisma.listingLead.findUniqueOrThrow({ where: { id: lead.id } })).state).toBe("added");
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: r.candidateId! } })).status).toBe("CONTACTED");
  });

  it("refuses a dismissed listing", async () => {
    const lead = await makeLead();
    await prisma.listingLead.update({ where: { id: lead.id }, data: { state: "dismissed" } });
    expect(await setDraftSent(USER, lead.id, true)).toHaveProperty("error");
    expect(await prisma.candidate.count({ where: { apartment: { address: lead.address } } })).toBe(0);
  });
});

describe("agent reports with nothing new", () => {
  const conn = () => prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } } });
  const report = async (messages: object[]) => runIngestion({ userId: USER, connectionId: (await conn()).id, trigger: "push", provider: new PushProvider({ agent: "test", chats: [], messages } as never), ignoreCursor: true });

  it("refresh the connection but leave no run record", async () => {
    const before = await prisma.ingestionRun.count();
    await prisma.connection.update({ where: { id: (await conn()).id }, data: { lastSyncedAt: null } });
    const s = await report([]);
    expect(s).toMatchObject({ runId: null, inputCount: 0, outputCount: 0 });
    expect(await prisma.ingestionRun.count()).toBe(before);
    expect((await conn()).lastSyncedAt).not.toBeNull();
  });

  it("are recorded as soon as they carry a message", async () => {
    const before = await prisma.ingestionRun.count();
    const chat = "972547770009@s.whatsapp.net";
    await prisma.chatAllowlist.create({ data: { connectionId: (await conn()).id, externalChatId: chat, label: "בדיקה" } });
    const s = await report([{ externalChatId: chat, chatTitle: "בדיקה", counterpartPhone: "+972547770009", externalId: "idle-test-1", direction: "inbound", senderLabel: "בדיקה", body: "שלום", sentAt: new Date().toISOString() }]);
    expect(s.runId).toBeTruthy();
    expect(await prisma.ingestionRun.count()).toBe(before + 1);
    const run = await prisma.ingestionRun.findUniqueOrThrow({ where: { id: s.runId! } });
    expect(run.endedAt).not.toBeNull();
    expect(run.inputCount).toBe(1);
  });

  it("a manual sync is always recorded, even when it finds nothing", async () => {
    const before = await prisma.ingestionRun.count();
    const s = await runIngestion({ userId: USER, connectionId: (await conn()).id, trigger: "manual", provider: new PushProvider({ agent: "test", chats: [], messages: [] } as never), ignoreCursor: true });
    expect(s.runId).toBeTruthy();
    expect(await prisma.ingestionRun.count()).toBe(before + 1);
  });
});
