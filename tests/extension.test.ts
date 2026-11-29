import { describe, expect, it } from "vitest";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const L = require("../browser-extension/lib.js") as typeof import("../browser-extension/lib.js");

describe("listing collector extension: pure logic", () => {
  it("recognizes only Facebook groups and Yad2 real-estate pages as sources", () => {
    expect(L.kindOf("https://www.facebook.com/groups/123456/")).toBe("facebook");
    expect(L.kindOf("https://www.yad2.co.il/realestate/rent?city=9000")).toBe("yad2");
    expect(L.kindOf("https://www.facebook.com/marketplace/")).toBeNull();
    expect(L.kindOf("https://www.yad2.co.il/vehicles/cars")).toBeNull();
    expect(L.kindOf("not a url")).toBeNull();
  });

  it("matches a page to a configured source, including Yad2's redirect to a regional path", () => {
    const sources = [{ url: "https://www.facebook.com/groups/BeerShevaRent", auto: false }, { url: "https://www.yad2.co.il/realestate/rent?city=9000&maxPrice=3500", auto: true }];
    expect(L.matchSource(sources, "https://www.facebook.com/groups/beershevarent/posts/99/")).toBe(sources[0]);
    expect(L.matchSource(sources, "https://www.facebook.com/groups/another-group")).toBeNull();
    expect(L.matchSource(sources, "https://www.yad2.co.il/realestate/rent/south?area=22&city=9000&maxPrice=3500")).toBe(sources[1]);
    expect(L.matchSource(sources, "https://www.yad2.co.il/realestate/rent/south?area=22&city=9000&maxPrice=6000")).toBeNull();
  });

  it("keeps offers and drops seekers, questions and posts without a price", () => {
    expect(L.looksLikeListing("להשכרה בעוזיה המלך 14! 3 וחצי חדרים 55 מטר, שכ״ד 2700 ש״ח, כניסה 1.9")).toBe(true);
    expect(L.looksLikeListing("📍אברהם אבינו 37\nדירת 3 חדרים מוארת\nשכ״ד 2400\nללא תיווך")).toBe(true);
    expect(L.looksLikeListing("מחפשת דירת 2 חדרים בשכונה ד׳ עד 2500 ש״ח, מישהו מכיר?")).toBe(false);
    expect(L.looksLikeListing("מישהו יודע איך מגיעים מהתחנה המרכזית לאוניברסיטה בשבת?")).toBe(false);
    expect(L.looksLikeListing("דירה מהממת")).toBe(false);
  });

  it("builds stable keys and the text sent to the scenario", () => {
    expect(L.hashText("abc")).toBe(L.hashText("abc"));
    expect(L.hashText("abc")).not.toBe(L.hashText("abd"));
    const t = L.listingText("yad2", { text: "₪ 2,500\nאברהם אבינו 40", url: "https://www.yad2.co.il/realestate/item/south/q4240zlq" });
    expect(t).toContain("יד2");
    expect(t).toContain("קישור למודעה: https://www.yad2.co.il/realestate/item/south/q4240zlq");
    expect(L.listingText("facebook", { text: "x", url: null })).not.toContain("קישור");
  });

  it("adds the Yad2 contact read from the listing page, and only what was actually found", () => {
    const base = { text: "₪ 2,500\nאברהם אבינו 40", url: "https://www.yad2.co.il/realestate/item/south/q4240zlq" };
    const full = L.listingText("yad2", { ...base, contact: { name: "דנה", agency: "נכסי הדרום", phone: "0551234567", details: "יש בנכס: מרוהטת\nאין בנכס: מעלית" } });
    expect(full).toContain("איש קשר: דנה");
    expect(full).toContain("טלפון: 0551234567");
    expect(full).toContain("משרד התיווך נכסי הדרום");
    expect(full).toContain("אין בנכס: מעלית");
    const nameOnly = L.listingText("yad2", { ...base, contact: { name: "יוסי", agency: null, phone: null, details: "" } });
    expect(nameOnly).toContain("איש קשר: יוסי");
    expect(nameOnly).not.toContain("טלפון");
    expect(nameOnly).not.toContain("תיווך");
  });

  it("schedules the next visit inside the active hours and never sooner than 60% of the gap", () => {
    const cfg = { ...L.DEFAULT_CONFIG, facebookVisitsPerDay: 3, activeFromHour: 8, activeToHour: 23 };
    const noon = new Date(2026, 10, 30, 12, 0, 0).getTime();
    for (const rand of [0, 0.5, 0.99]) {
      const next = L.nextVisitAt(noon, cfg, "facebook", rand);
      expect(next - noon).toBeGreaterThanOrEqual(0.6 * 5 * 3600_000);
      expect(L.inActiveHours(next, cfg)).toBe(true);
    }
    const late = new Date(2026, 10, 30, 22, 30, 0).getTime();
    const next = new Date(L.nextVisitAt(late, cfg, "facebook", 0.5));
    expect(next.getDate()).toBe(1); // rolls to the next morning
    expect(next.getHours()).toBe(8);
    expect(L.inActiveHours(new Date(2026, 10, 30, 2, 0, 0).getTime(), cfg)).toBe(false);
  });
});
