import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { processListingText } = await import("@/lib/listings/process");
const { groundExtraction, numbersInText, missingRequired } = await import("@/lib/listings/extract");
const { matchScore } = await import("@/lib/listings/match");
const { rescoreAll } = await import("@/lib/listings/score");
const { newAgentKey, keyRef } = await import("@/lib/integrations/agent-key");
const { POST } = await import("@/app/api/integrations/listings/text/route");

const USER = "user-demo";
const TEXT = `להשכרה ברחוב רגר 120, באר שבע! 3 וחצי חדרים, 70 מ"ר, קומה 2, מרוהטת, ממ"ד.
2,400 ש"ח לחודש, ללא תיווך. 10 דקות הליכה מהאוניברסיטה. כניסה 1.8. דני 050-1234567`;

const base = {
  source: null, source_url: null, address: "רגר 120", city: "באר שבע", monthly_rent: 2400, rooms: 3.5, size_sqm: 70, floor: 2,
  furnished: true, pets_allowed: null, shelter_available: true, brokerage_fee: false, available_from: "1.8",
  distance_to_university_minutes: 10, contact_name: "דני", contact_phone: "050-1234567", features: ["ממ\"ד"],
};
const model = (out: object) => async () => ({ output: out, raw: JSON.stringify(out), model: "test-model" });

describe("process 1: match score (rules in code)", () => {
  const prefs = { maxRent: 2500, desiredRooms: 3, maxDistanceMinutes: 15 };
  it("gives 50 + 30 + 20 exactly as the scenario", () => {
    expect(matchScore({ monthlyRent: 2400, roomCount: 3.5, distanceMinutes: 10 }, prefs)).toEqual({ score: 100, detail: { budget: 50, rooms: 30, distance: 20 } });
    expect(matchScore({ monthlyRent: 2600, roomCount: 3, distanceMinutes: 20 }, prefs).score).toBe(30);
  });
  it("gives no points for a value the listing does not state", () => {
    expect(matchScore({ monthlyRent: null, roomCount: null, distanceMinutes: null }, prefs).score).toBe(0);
  });
});

describe("process 1: checks after the model", () => {
  it("reads numbers the way listings write them", () => {
    const n = numbersInText("3 וחצי חדרים, 2,400 ש\"ח, או שלושה חדרים ב-2.5 אלף");
    for (const v of [3.5, 2400, 3, 2500]) expect(n.has(v)).toBe(true);
  });
  it("keeps values that are in the text and sets the description to the original text", () => {
    const { listing, corrections } = groundExtraction(base, TEXT, null);
    expect(corrections).toEqual([]);
    expect(listing.description).toBe(TEXT.trim());
    expect(listing.monthly_rent).toBe(2400);
  });
  it("drops values the model invented", () => {
    const { listing, corrections } = groundExtraction({ ...base, monthly_rent: 2300, contact_phone: "0529999999", pets_allowed: true, city: "תל אביב" }, TEXT, null);
    expect(listing.monthly_rent).toBeNull();
    expect(listing.contact_phone).toBeNull();
    expect(listing.pets_allowed).toBeNull();
    expect(listing.city).toBeNull();
    expect(corrections.map((c) => c.field).sort()).toEqual(["city", "contact_phone", "monthly_rent", "pets_allowed"]);
  });
  it("does not accept 'no brokerage' unless the listing says so", () => {
    const { listing } = groundExtraction(base, TEXT.replace("ללא תיווך", ""), null);
    expect(listing.brokerage_fee).toBeNull();
    for (const phrase of ["לא דרך מתווך", "בלי תיווך", "ללא דמי תיווך"]) {
      expect(groundExtraction(base, TEXT.replace("ללא תיווך", phrase), null).listing.brokerage_fee).toBe(false);
    }
  });
  it("requires address, rent, rooms, description and phone", () => {
    expect(missingRequired({ address: "x", monthly_rent: 0, rooms: 2, description: "d", contact_phone: null })).toEqual(["שכר דירה", "טלפון"]);
  });
});

describe("process 1: the whole run", () => {
  it("stores a new listing without a score when there are no preferences", async () => {
    const r = await processListingText(USER, { text: TEXT }, { trigger: "test", callModel: model(base) });
    expect(r.status).toBe("created");
    if (r.status !== "created") return;
    expect(r.score).toBeNull();
    const lead = await prisma.listingLead.findUniqueOrThrow({ where: { id: r.leadId } });
    expect(lead.contactPhone).toBe("+972501234567");
    expect(lead.description).toBe(TEXT.trim());
    const run = await prisma.ingestionRun.findUniqueOrThrow({ where: { id: r.runId } });
    expect(run.provider).toBe("listings_ai");
    expect(run.outputCount).toBe(1);
    expect(JSON.parse(run.log!).steps.map((s: { step: string }) => s.step)).toEqual(["received", "extract", "ground", "validate", "dedupe", "store", "score", "outreach", "alert"]);
    // process 2 runs on the site's own score; without preferences there is none, so it stops
    expect(JSON.parse(lead.details!).outreach.status).toBe("invalid_score");
  });

  it("stops at the duplicate check for the same address and phone", async () => {
    const r = await processListingText(USER, { text: TEXT + " 🙂" }, { trigger: "test", callModel: model(base) });
    expect(r.status).toBe("duplicate");
    expect(await prisma.listingLead.count({ where: { userId: USER, address: "רגר 120" } })).toBe(1);
  });

  it("rejects a listing whose required fields are missing (after the invented phone was dropped)", async () => {
    const text = "להשכרה ברחוב הדקל 5, 2 חדרים, 1,900 ש\"ח. לפרטים בפרטי.";
    const r = await processListingText(USER, { text }, { trigger: "test", callModel: model({ ...base, address: "הדקל 5", rooms: 2, monthly_rent: 1900, contact_phone: "0501112222" }) });
    expect(r.status).toBe("invalid");
    if (r.status === "invalid") expect(r.missing).toEqual(["טלפון"]);
    expect(await prisma.listingLead.count({ where: { userId: USER, address: "הדקל 5" } })).toBe(0);
  });

  it("scores a new listing and alerts (notification + e-mail) at or above the threshold", async () => {
    await prisma.searchPreference.create({ data: { userId: USER, maxRent: 2500, desiredRooms: 3, maxDistanceMinutes: 15, alertEmail: "student@example.com" } });
    expect(await rescoreAll(USER)).toBeGreaterThan(0);
    expect((await prisma.listingLead.findFirstOrThrow({ where: { address: "רגר 120" } })).matchScore).toBe(100);

    process.env.RESEND_API_KEY = "test-key";
    const sent: { to: string[]; html: string }[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response("{}", { status: 200 }); }) as unknown as typeof fetch;
    const text = "דירה ברחוב יהודה הלוי 30, 3 חדרים, 2,200 ש\"ח, 5 דקות מהאוניברסיטה. 052-7654321";
    const before = await prisma.notification.count({ where: { userId: USER } });
    const r = await processListingText(USER, { text }, { trigger: "test", fetchImpl, callModel: model({ ...base, address: "יהודה הלוי 30", city: null, rooms: 3, monthly_rent: 2200, size_sqm: null, floor: null, furnished: null, shelter_available: null, brokerage_fee: null, available_from: null, distance_to_university_minutes: 5, contact_name: null, contact_phone: "052-7654321", features: [] }) });
    delete process.env.RESEND_API_KEY;
    expect(r.status).toBe("created");
    if (r.status !== "created") return;
    expect(r.score).toBe(100);
    expect(r.alert).toEqual({ notified: true, email: "sent" });
    expect(sent[0].to).toEqual(["student@example.com"]);
    expect(sent[0].html).toContain("יהודה הלוי 30");
    expect(await prisma.notification.count({ where: { userId: USER } })).toBe(before + 1);
  });

  it("does not alert below the threshold", async () => {
    const text = "ברחוב ביאליק 7: 2 חדרים ב-3,100 ש\"ח. טלפון 054-3332211";
    const r = await processListingText(USER, { text }, { trigger: "test", callModel: model({ ...base, address: "ביאליק 7", city: null, rooms: 2, monthly_rent: 3100, size_sqm: null, floor: null, furnished: null, shelter_available: null, brokerage_fee: null, available_from: null, distance_to_university_minutes: null, contact_name: null, contact_phone: "054-3332211", features: [] }) });
    expect(r.status === "created" && r.score).toBe(0);
    expect(r.status === "created" && r.alert).toBeNull();
  });
});

describe("process 1: webhook", () => {
  it("needs the listings key", async () => {
    const res = await POST(new Request("http://x/api/integrations/listings/text", { method: "POST", body: JSON.stringify({ listing_text: TEXT }) }));
    expect(res.status).toBe(401);
  });
  it("answers 502 with a clear message when the model is not available (no key in tests)", async () => {
    const key = newAgentKey();
    await prisma.connection.upsert({ where: { userId_provider: { userId: USER, provider: "listings" } }, update: { secretRef: await keyRef(key) }, create: { userId: USER, provider: "listings", secretRef: await keyRef(key) } });
    const res = await POST(new Request("http://x/api/integrations/listings/text", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ listing_text: TEXT }) }));
    expect(res.status).toBe(502);
    expect((await res.json()).message).toContain("מפתח");
  });
});
