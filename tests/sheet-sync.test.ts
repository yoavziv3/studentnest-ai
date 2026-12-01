import { describe, expect, it } from "vitest";
import { freshTestDb } from "./setup-db";

freshTestDb();
process.env.GEOCODING = "off";
const { prisma } = await import("@/lib/db");
const { parseCsv, parseSheetUrl, rowToListing, setSheetConfig, syncSheet, sheetCsvUrl } = await import("@/lib/listings/sheet-sync");

const USER = "user-demo";
const HEADER = "id,source,source_url,address,city,monthly_rent,rooms,size_sqm,floor,furnished,pets_allowed,shelter_available,brokerage_fee,available_from,distance_to_university_minutes,contact_name,contact_phone,features,description,created_at,match_score,status";
const ROW_A = `,,,רחוב הבדיקה 36,,2400,3,,0,,TRUE,,FALSE,1.9,10,אליעד,0541112233,"מוארת, מרווחת","שורה ראשונה\n\nשכ""ד 2,400",2026-11-30,80,`;
const ROW_B = `,,,רחוב הבדיקה 12,,"3,100",2.5,60,2,TRUE,,TRUE,,,,דנה,054-2223344,,,2026-11-30,100,`;
const csv = (...rows: string[]) => [HEADER, ...rows].join("\r\n");
const sheet = (body: string, type = "text/csv; charset=utf-8", status = 200) => { let calls = 0; const f = (async () => { calls++; return new Response(body, { status, headers: { "content-type": type } }); }) as unknown as typeof fetch; return { f, calls: () => calls }; };

describe("discovery sheet sync", () => {
  it("parses sheet links and refuses anything that is not a Google Sheet", () => {
    expect(parseSheetUrl("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_x/edit?gid=7#gid=7")).toEqual({ sheetId: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_x", gid: "7" });
    expect(parseSheetUrl("https://evil.example/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_x")).toBeNull();
    expect(parseSheetUrl("http://169.254.169.254/latest")).toBeNull();
    expect(sheetCsvUrl({ sheetId: "x".repeat(30), gid: "0" })).toMatch(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/x+\/export\?format=csv&gid=0$/);
  });

  it("reads quoted cells with commas, quotes and line breaks, and keeps empty cells unknown", () => {
    const [h, a, b] = parseCsv(csv(ROW_A, ROW_B));
    expect(parseCsv(csv(ROW_A, ROW_B))).toHaveLength(3);
    const la = rowToListing(h, a), lb = rowToListing(h, b);
    expect(la).toMatchObject({ address: "רחוב הבדיקה 36", monthly_rent: 2400, floor: 0, pets_allowed: true, brokerage_fee: false, furnished: null, size_sqm: null, features: ["מוארת", "מרווחת"] });
    expect(la.description).toContain('שכ"ד 2,400');
    expect(lb).toMatchObject({ monthly_rent: 3100, rooms: 2.5, furnished: true, features: null, source_url: null });
  });

  it("does nothing until a sheet is configured", async () => {
    expect(await syncSheet(USER, { fetchImpl: sheet(csv(ROW_A)).f })).toEqual({ ran: false, reason: "not_configured" });
  });

  it("stores new rows once, is throttled between runs, and picks up a row added later", async () => {
    await setSheetConfig(USER, { sheetId: "s".repeat(30), gid: "0" });
    const first = await syncSheet(USER, { fetchImpl: sheet(csv(ROW_A)).f });
    expect(first).toMatchObject({ ran: true, rows: 1, created: 1, error: null });
    const lead = await prisma.listingLead.findFirstOrThrow({ where: { userId: USER, address: "רחוב הבדיקה 36" } });
    expect(lead.contactPhone).toBe("+972541112233");
    expect(lead.state).toBe("new");

    const s = sheet(csv(ROW_A, ROW_B));
    expect(await syncSheet(USER, { fetchImpl: s.f })).toEqual({ ran: false, reason: "throttled" });
    expect(s.calls()).toBe(0);
    expect(await syncSheet(USER, { force: true, fetchImpl: s.f })).toMatchObject({ ran: true, rows: 2, created: 1 });
    expect(await syncSheet(USER, { force: true, fetchImpl: s.f })).toMatchObject({ ran: true, rows: 2, created: 0 });
    expect(await prisma.listingLead.count({ where: { userId: USER } })).toBe(2);
  });

  it("records a locked sheet as an error instead of throwing, and keeps existing leads", async () => {
    const r = await syncSheet(USER, { force: true, fetchImpl: sheet("<html>Sign in</html>", "text/html", 200).f });
    expect(r).toMatchObject({ ran: true, created: 0 });
    expect(r.ran && r.error).toContain("אינו פתוח");
    const conn = await prisma.connection.findUniqueOrThrow({ where: { userId_provider: { userId: USER, provider: "listings" } } });
    expect(conn.lastError).toContain("אינו פתוח");
    expect(await prisma.listingLead.count({ where: { userId: USER } })).toBe(2);
  });
});
