import { describe, expect, it } from "vitest";
import { EMPTY_FILTER, filterLeads, toLeadView, type LeadView } from "@/lib/listings/view";

const row = (o: Partial<Parameters<typeof toLeadView>[0]> & { id: string; d?: Record<string, unknown> }) =>
  toLeadView({ state: "new", candidateId: null, source: "יד2", sourceUrl: null, address: `רחוב ${o.id}`, city: "באר שבע", monthlyRent: 3000, roomCount: 3, sqm: 70, furnished: null, contactName: null, contactPhone: null, description: null, createdAt: new Date("2026-11-29T10:00:00Z"), details: JSON.stringify(o.d ?? {}), ...o });

const leads: LeadView[] = [
  row({ id: "a", lat: 31.27008, lng: 34.79608, monthlyRent: 2400, roomCount: 3, furnished: true, createdAt: new Date("2026-11-29T12:00:00Z"), d: { distance_to_university_minutes: 10, pets_allowed: true, brokerage_fee: false } }),
  row({ id: "b", monthlyRent: 2700, roomCount: 3.5, d: { shelter_available: true, brokerage_fee: null } }),
  row({ id: "c", lat: 31.235, lng: 34.775, monthlyRent: 4100, roomCount: 4.5, d: { distance_to_university_minutes: 25, brokerage_fee: true } }),
  row({ id: "d", monthlyRent: null, roomCount: null, address: "וינגייט 5" }),
  row({ id: "e", monthlyRent: 1900, roomCount: 2.5, state: "dismissed" }),
];
const ids = (f: Partial<typeof EMPTY_FILTER>) => filterLeads(leads, { ...EMPTY_FILTER, ...f }).map((l) => l.id).sort().join("");

describe("apartment search filters", () => {
  it("hides dismissed listings unless asked, newest first by default", () => {
    expect(ids({})).toBe("abcd");
    expect(ids({ showDismissed: true })).toBe("abcde");
    expect(filterLeads(leads, EMPTY_FILTER)[0].id).toBe("a");
  });

  it("price range excludes listings with an unknown rent", () => {
    expect(ids({ maxRent: 3000 })).toBe("ab");
    expect(ids({ minRent: 2500, maxRent: 5000 })).toBe("bc");
  });

  it("room range is inclusive, covers half rooms, and excludes listings with an unknown room count", () => {
    expect(ids({ minRooms: 3, maxRooms: 3.5 })).toBe("ab");
    expect(ids({ minRooms: 4 })).toBe("c");
    expect(ids({ maxRooms: 2.5, showDismissed: true })).toBe("e");
    expect(ids({ minRooms: 3 })).toBe("abc");
  });

  it("distance in km is computed from the position; unlocated addresses are kept or dropped by the user's choice", () => {
    const near = leads.find((l) => l.id === "a")!, far = leads.find((l) => l.id === "c")!;
    expect(near.distanceKm).toBeGreaterThan(0.9);
    expect(near.distanceKm).toBeLessThan(1.1);
    expect(far.distanceKm).toBeGreaterThan(3);
    expect(leads.find((l) => l.id === "b")!.distanceKm).toBeNull();
    expect(ids({ maxDistanceKm: 1.5 })).toBe("abd");
    expect(ids({ maxDistanceKm: 1.5, includeUnknownDistance: false })).toBe("a");
  });

  it("preference checkboxes require an explicit statement in the listing", () => {
    expect(ids({ furnished: true })).toBe("a");
    expect(ids({ petsAllowed: true })).toBe("a");
    expect(ids({ shelter: true })).toBe("b");
    expect(ids({ noBrokerage: true })).toBe("a"); // null (not stated) is not "no brokerage"
  });

  it("text search covers the address, and price sorting puts unknown rents last", () => {
    expect(ids({ query: "וינגייט" })).toBe("d");
    expect(filterLeads(leads, { ...EMPTY_FILTER, sort: "priceAsc" }).map((l) => l.id).join("")).toBe("abcd");
    expect(filterLeads(leads, { ...EMPTY_FILTER, sort: "priceDesc" }).map((l) => l.id).join("")).toBe("cbad");
  });
});
