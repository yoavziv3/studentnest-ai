import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
const { prisma } = await import("@/lib/db");
const { intakeListing } = await import("@/lib/listings/intake");
const { publishListing, pullShared, siteOwnerId } = await import("@/lib/listings/shared");
const { refreshListings, setSheetConfig, syncSheet } = await import("@/lib/listings/sheet-sync");
const { newAgentKey, keyRef } = await import("@/lib/integrations/agent-key");
const { POST } = await import("@/app/api/integrations/listings/intake/route");

const OWNER = "user-demo";
const listing = (address: string, phone: string, rent = 2400) => ({ address, city: "באר שבע", monthly_rent: rent, rooms: 3, distance_to_university_minutes: 10, contact_name: "בדיקה", contact_phone: phone, description: `להשכרה ${address}`, match_score: 100 });
const account = async (id: string, prefs?: { maxRent: number }) => {
  await prisma.user.create({ data: { id, email: `${id}@test.local`, name: id, passwordHash: "x", createdAt: new Date(Date.now() + 1000) } });
  if (prefs) await prisma.searchPreference.create({ data: { userId: id, desiredRooms: 3, maxDistanceMinutes: 15, ...prefs } });
};
const leads = (userId: string) => prisma.listingLead.findMany({ where: { userId }, orderBy: { address: "asc" } });
const deliver = async (key: string, l: unknown) => (await POST(new Request("http://x.test", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ listing: l }) }))).json();
const keyFor = async (userId: string) => { const key = newAgentKey(); const secretRef = await keyRef(key); await prisma.connection.upsert({ where: { userId_provider: { userId, provider: "listings" } }, update: { secretRef }, create: { userId, provider: "listings", state: "needs_setup", secretRef } }); return key; };

await account("rich", { maxRent: 3000 });
await account("poor", { maxRent: 1500 });
await account("noprefs");

describe("shared listing bank", () => {
  it("treats the first account as the site owner", async () => { expect(await siteOwnerId()).toBe(OWNER); });

  it("a listing delivered with the owner's key reaches every account, each with its own score and alert", async () => {
    const key = await keyFor(OWNER);
    expect(await deliver(key, listing("רחוב משותף 1", "0541110001"))).toMatchObject({ ok: true, created: true, shared: true });
    expect((await leads("rich")).map((l) => l.matchScore)).toEqual([100]);
    expect((await leads("poor")).map((l) => l.matchScore)).toEqual([50]);
    expect(await prisma.notification.count({ where: { userId: "rich" } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: "poor" } })).toBe(0);
    // no preferences yet: the listing arrives on the next visit, without a score
    expect(await leads("noprefs")).toHaveLength(0);
    expect(await pullShared("noprefs")).toBe(1);
    expect((await leads("noprefs"))[0]).toMatchObject({ matchScore: null, state: "new" });
    const bank = await prisma.sharedListing.findFirstOrThrow();
    expect(JSON.parse(bank.listing)).not.toHaveProperty("match_score");
    expect((await leads(OWNER)).find((l) => l.address === "רחוב משותף 1")!.sharedId).toBe(bank.id);
  });

  it("delivering or pulling again adds nothing", async () => {
    await deliver(await keyFor(OWNER), listing("רחוב משותף 1", "054-1110001"));
    expect(await Promise.all([pullShared("rich"), pullShared("rich"), pullShared("noprefs")])).toEqual([0, 0, 0]);
    expect(await prisma.sharedListing.count()).toBe(1);
    expect(await leads("rich")).toHaveLength(1);
    expect(await prisma.notification.count({ where: { userId: "rich" } })).toBe(1);
  });

  it("a pasted listing stays in its own account", async () => {
    await intakeListing("rich", listing("רחוב פרטי 7", "0541110007"));
    for (const u of [OWNER, "poor", "noprefs"]) { await pullShared(u); expect((await leads(u)).some((l) => l.address === "רחוב פרטי 7")).toBe(false); }
    expect((await leads("rich")).find((l) => l.address === "רחוב פרטי 7")!.sharedId).toBeNull();
    expect(await prisma.sharedListing.count()).toBe(1);
  });

  it("dismissing a shared listing hides it for that student only, and it does not come back", async () => {
    await prisma.listingLead.updateMany({ where: { userId: "poor" }, data: { state: "dismissed" } });
    await pullShared("poor");
    expect((await leads("poor")).map((l) => l.state)).toEqual(["dismissed"]);
    expect((await leads("rich")).find((l) => l.sharedId)!.state).toBe("new");
  });

  it("another account's key or sheet feeds that account alone", async () => {
    expect(await deliver(await keyFor("poor"), listing("רחוב זר 9", "0541110009"))).toMatchObject({ ok: true, created: true, shared: false });
    await setSheetConfig("poor", { sheetId: "p".repeat(30), gid: "0" });
    const f = (async () => new Response("address,monthly_rent,rooms,contact_phone\nרחוב זר 10,2000,3,0541110010", { headers: { "content-type": "text/csv" } })) as unknown as typeof fetch;
    expect(await syncSheet("poor", { force: true, fetchImpl: f })).toMatchObject({ created: 1 });
    expect(await publishListing("poor", listing("רחוב זר 11", "0541110011"), "make")).toEqual({ shared: false, delivered: 0 });
    expect(await prisma.sharedListing.count()).toBe(1);
    await pullShared("rich");
    expect((await leads("rich")).some((l) => l.address.startsWith("רחוב זר"))).toBe(false);
  });

  it("the owner's sheet fills the bank, including rows the owner already had, and a new account gets them all", async () => {
    await intakeListing(OWNER, listing("רחוב ותיק 3", "0541110003"), { geocode: false });
    await prisma.listingLead.updateMany({ where: { userId: OWNER, address: "רחוב ותיק 3" }, data: { lat: 31.25, lng: 34.8, geoStatus: "ok" } });
    await setSheetConfig(OWNER, { sheetId: "o".repeat(30), gid: "0" });
    const f = (async () => new Response("address,monthly_rent,rooms,contact_phone\nרחוב ותיק 3,2400,3,0541110003\nרחוב גיליון 4,2200,2.5,0541110004", { headers: { "content-type": "text/csv" } })) as unknown as typeof fetch;
    expect(await syncSheet(OWNER, { force: true, fetchImpl: f })).toMatchObject({ rows: 2, created: 1, error: null });
    expect(await prisma.sharedListing.count()).toBe(3);
    await account("fresh");
    await refreshListings("fresh"); // the owner's sheet was just read, so this only copies
    const got = await leads("fresh");
    expect(got.map((l) => l.address)).toEqual(["רחוב גיליון 4", "רחוב ותיק 3", "רחוב משותף 1"]);
    expect(got.find((l) => l.address === "רחוב ותיק 3")).toMatchObject({ geoStatus: "ok", lat: 31.25 });
    expect(await prisma.notification.count({ where: { userId: "fresh" } })).toBe(0);
  });
});
