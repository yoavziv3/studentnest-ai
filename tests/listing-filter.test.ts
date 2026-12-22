import { describe, expect, it } from "vitest";
import { EMPTY_FILTER, filterFromPreferences, filterLeads, NO_LIMIT, preferencesFromFilter, toLeadView, walkMinutes, type LeadView } from "@/lib/listings/view";
import { matchScore } from "@/lib/listings/match";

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

  it("distance is in walking minutes: the listing's own figure first, otherwise an estimate from the map", () => {
    const near = leads.find((l) => l.id === "a")!, far = leads.find((l) => l.id === "c")!;
    expect(near.distanceKm).toBeGreaterThan(0.9);
    expect(near.distanceKm).toBeLessThan(1.1);
    expect(far.distanceKm).toBeGreaterThan(3);
    expect(leads.find((l) => l.id === "b")!.distanceKm).toBeNull();
    expect(walkMinutes(near)).toBe(10); // stated in the listing
    expect(walkMinutes({ distanceMinutes: null, distanceKm: 1.5 })).toBe(18); // 12 minutes per km
    expect(walkMinutes({ distanceMinutes: 7, distanceKm: 3 })).toBe(7);
    expect(walkMinutes({ distanceMinutes: null, distanceKm: null })).toBeNull();
  });

  it("unknown distances are kept or dropped by the user's choice", () => {
    expect(ids({ maxDistanceMinutes: 15 })).toBe("abd");
    expect(ids({ maxDistanceMinutes: 15, includeUnknownDistance: false })).toBe("a");
    expect(ids({ maxDistanceMinutes: 25, includeUnknownDistance: false })).toBe("ac");
    expect(ids({ maxDistanceMinutes: 5, includeUnknownDistance: false })).toBe("");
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

  it("the sliders are the saved preferences: highest rent, fewest rooms, longest walk", () => {
    const f = { ...EMPTY_FILTER, minRent: 1500, maxRent: 2500, minRooms: 3, maxRooms: 4, maxDistanceMinutes: 15 };
    expect(preferencesFromFilter(f)).toEqual({ maxRent: 2500, desiredRooms: 3, maxDistanceMinutes: 15 });
    const back = filterFromPreferences(preferencesFromFilter(f));
    expect(back).toMatchObject({ maxRent: 2500, minRooms: 3, maxDistanceMinutes: 15, minRent: null, maxRooms: null });
  });

  it("a thumb on 'no limit' is stored as the widest value and comes back as no limit", () => {
    expect(preferencesFromFilter(EMPTY_FILTER)).toEqual(NO_LIMIT);
    expect(filterFromPreferences(NO_LIMIT)).toEqual(EMPTY_FILTER);
    expect(filterFromPreferences(null)).toEqual(EMPTY_FILTER);
    // no limit on a value gives its points to every listing that states the value, and none to one that does not
    expect(matchScore({ monthlyRent: 9000, roomCount: 1, distanceMinutes: 90 }, NO_LIMIT).score).toBe(100);
    expect(matchScore({ monthlyRent: null, roomCount: 2, distanceMinutes: null }, NO_LIMIT).score).toBe(30);
  });

  it("the same numbers filter the list and score the listing", () => {
    const f = { ...EMPTY_FILTER, maxRent: 2500, minRooms: 3, maxDistanceMinutes: 15, includeUnknownDistance: false };
    const passing = filterLeads(leads, f);
    expect(passing.map((l) => l.id)).toEqual(["a"]);
    const a = passing[0];
    expect(matchScore({ monthlyRent: a.monthlyRent, roomCount: a.roomCount, distanceMinutes: a.distanceMinutes }, preferencesFromFilter(f)).score).toBe(100);
  });
});
