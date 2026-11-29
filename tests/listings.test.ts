import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { intakeListing, addLeadToPipeline, leadDedupeKey } = await import("@/lib/listings/intake");
const { newAgentKey, keyRef } = await import("@/lib/integrations/agent-key");
const { POST } = await import("@/app/api/integrations/listings/intake/route");

const USER = "user-demo";
// Shape produced by the discovery scenario's AI step (ApartmentExtraction) for its own test listing.
const listing = {
  source: null, source_url: null, address: "עוזיה המלך 14", city: null, monthly_rent: 2700, rooms: 3.5, size_sqm: 55, floor: 3,
  furnished: true, pets_allowed: null, shelter_available: true, brokerage_fee: null, available_from: "1.9",
  distance_to_university_minutes: null, contact_name: null, contact_phone: "0541234567", features: ["פרקטים בחדרים"],
  description: "להשכרה בעוזיה המלך 14! 3 וחצי חדרים 55 מטר",
};

describe("listing intake from the discovery process", () => {
  it("stores a lead, keeps nulls as unknown and normalizes the phone", async () => {
    const r = await intakeListing(USER, listing);
    expect(r.ok && r.created).toBe(true);
    const lead = await prisma.listingLead.findFirstOrThrow({ where: { userId: USER, address: "עוזיה המלך 14" } });
    expect(lead.state).toBe("new");
    expect(lead.contactPhone).toBe("+972541234567");
    expect(lead.roomCount).toBe(3.5);
    expect(lead.contactName).toBeNull();
    expect(JSON.parse(lead.details!).brokerage_fee).toBeNull();
    // no CRM card yet
    expect(await prisma.apartment.count({ where: { address: "עוזיה המלך 14" } })).toBe(0);
  });

  it("is idempotent: the same listing (even with spacing/phone formatting differences) is not stored twice", async () => {
    const r = await intakeListing(USER, { ...listing, address: " עוזיה  המלך 14 ", contact_phone: "054-1234567" });
    expect(r.ok && r.created).toBe(false);
    expect(await prisma.listingLead.count({ where: { userId: USER } })).toBe(1);
    expect(leadDedupeKey({ source_url: "https://x.test/1", address: "a b", contact_phone: null })).toBe("url:https://x.test/1");
  });

  it("accepts the model answer as text and rejects a listing without an address", async () => {
    const asText = "```json\n" + JSON.stringify({ ...listing, address: "אברהם אבינו 37", contact_phone: "0531234567", contact_name: "אליעד", brokerage_fee: false, floor: 0 }) + "\n```";
    const ok = await intakeListing(USER, asText);
    expect(ok.ok && ok.created).toBe(true);
    const bad = await intakeListing(USER, { ...listing, address: null });
    expect(bad.ok).toBe(false);
    const wrongType = await intakeListing(USER, { ...listing, address: "רחוב אחר 1", brokerage_fee: 0 });
    expect(wrongType.ok).toBe(false);
  });

  it("adding a lead creates a SAVED card with the landlord's E.164 phone and listing facts as notes; adding twice is a no-op", async () => {
    const lead = await prisma.listingLead.findFirstOrThrow({ where: { userId: USER, address: "אברהם אבינו 37" } });
    const r = await addLeadToPipeline(USER, lead.id);
    if ("error" in r) throw new Error(r.error);
    const cand = await prisma.candidate.findUniqueOrThrow({ where: { id: r.candidateId }, include: { apartment: true, contacts: true } });
    expect(cand.status).toBe("SAVED");
    expect(cand.apartment.monthlyRent).toBe(2700);
    expect(cand.contacts[0]).toMatchObject({ name: "אליעד", phoneE164: "+972531234567" });
    expect(cand.notes).toContain("קומה: קרקע");
    expect(cand.notes).toContain("ללא תיווך");
    const again = await addLeadToPipeline(USER, lead.id);
    expect("candidateId" in again && again.candidateId).toBe(r.candidateId);
    expect(await prisma.apartment.count({ where: { address: "אברהם אבינו 37" } })).toBe(1);
    expect((await addLeadToPipeline("someone-else", lead.id))).toHaveProperty("error");
  });
});

describe("first stage depends on having a real phone number", () => {
  it("a listing without a usable phone starts in NEEDS_CONTACT, and the first outbound message moves it to CONTACTED", async () => {
    const r = await intakeListing(USER, { ...listing, address: "וינגייט 5", contact_name: "רון", contact_phone: null });
    if (!r.ok) throw new Error("intake failed");
    const added = await addLeadToPipeline(USER, r.leadId);
    if ("error" in added) throw new Error(added.error);
    const cand = await prisma.candidate.findUniqueOrThrow({ where: { id: added.candidateId }, include: { contacts: true } });
    expect(cand.status).toBe("NEEDS_CONTACT");
    expect(cand.contacts[0]).toMatchObject({ name: "רון", phoneE164: null });

    // the student got the real number, wrote on WhatsApp, and the Mac agent delivered that message
    const { runIngestion } = await import("@/lib/ingestion/pipeline");
    const { PushProvider } = await import("@/lib/integrations/push");
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "mac_whatsapp" } } });
    const chat = "972541112233@s.whatsapp.net";
    await prisma.chatAllowlist.create({ data: { connectionId: conn.id, externalChatId: chat, label: "רון", candidateId: cand.id } });
    const payload = { agent: "test", chats: [], messages: [{ externalChatId: chat, chatTitle: "רון", counterpartPhone: "+972541112233", externalId: "out-1", direction: "outbound" as const, senderLabel: "אני", body: "היי רון, ראיתי את המודעה על הדירה בוינגייט", sentAt: new Date(Date.now() - 60 * 60_000).toISOString() }] }; // recent: the 12-hour no-reply rule must not kick in
    await runIngestion({ userId: USER, connectionId: conn.id, trigger: "push", provider: new PushProvider(payload), ignoreCursor: true });
    expect((await prisma.candidate.findUniqueOrThrow({ where: { id: cand.id } })).status).toBe("CONTACTED");
  });
});

describe("POST /api/integrations/listings/intake", () => {
  const call = (key: string | null, body: unknown) => POST(new Request("http://x/api/integrations/listings/intake", { method: "POST", headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body) }));

  it("accepts only a listings key: no key and a message-push key are both refused", async () => {
    const listingsKey = newAgentKey();
    const makeKey = newAgentKey();
    await prisma.connection.upsert({ where: { userId_provider: { userId: USER, provider: "listings" } }, update: { secretRef: await keyRef(listingsKey) }, create: { userId: USER, provider: "listings", secretRef: await keyRef(listingsKey) } });
    await prisma.connection.update({ where: { userId_provider: { userId: USER, provider: "make" } }, data: { secretRef: await keyRef(makeKey) } });
    expect((await call(null, { listing })).status).toBe(401);
    expect((await call(makeKey, { listing })).status).toBe(401);
    const ok = await call(listingsKey, { listing: { ...listing, address: "רגר 100", contact_phone: null } });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, created: true, state: "new" });
    expect((await call(listingsKey, { listing: "not json at all" })).status).toBe(422);
  });

  it("a listings key cannot push messages into the CRM", async () => {
    const { connectionForAgentKey } = await import("@/lib/ingestion/agent-auth");
    const k = newAgentKey();
    await prisma.connection.update({ where: { userId_provider: { userId: USER, provider: "listings" } }, data: { secretRef: await keyRef(k) } });
    expect(await connectionForAgentKey(new Request("http://x", { headers: { authorization: `Bearer ${k}` } }))).toBeNull();
  });
});
