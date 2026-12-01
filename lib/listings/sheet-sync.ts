import { prisma, parseJson } from "@/lib/db";
import { intakeListing, leadDedupeKey, ListingExtractionSchema } from "@/lib/listings/intake";

/**
 * Continuous read of the discovery process's Google Sheet ("StudentNest - Apartments Database").
 * The sheet must be viewable by link; it is fetched as CSV, never written to. Every row that is not
 * yet a lead goes through the same validation and dedupe as a listing delivered over HTTP.
 * The sheet reference lives on the user's `listings` connection (lastSyncCursor), not in the repository.
 */
export const SHEET_SYNC_MIN_INTERVAL_MS = 5 * 60_000;
const MAX_NEW_PER_RUN = 20; // keeps one request well inside the D1 query budget
const MAX_ROWS = 1000;

export interface SheetRef { sheetId: string; gid: string }
export interface SheetSyncStatus { at: string; rows: number; created: number; invalid: number; error: string | null }
export type SheetSyncResult = { ran: false; reason: "not_configured" | "throttled" } | ({ ran: true } & SheetSyncStatus);

/** Accepts a full Google Sheets URL (any tab) or a bare id. Anything else is rejected, so only docs.google.com is ever fetched. */
export function parseSheetUrl(input: string): SheetRef | null {
  const s = input.trim();
  const m = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,80})(?:[/?#]|$)/.exec(s);
  const sheetId = m?.[1] ?? (/^[A-Za-z0-9_-]{20,80}$/.test(s) ? s : null);
  if (!sheetId) return null;
  const gid = /[?#&]gid=(\d{1,12})/.exec(s)?.[1] ?? "0";
  return { sheetId, gid };
}

export const sheetCsvUrl = (r: SheetRef) => `https://docs.google.com/spreadsheets/d/${r.sheetId}/export?format=csv&gid=${r.gid}`;
export const sheetViewUrl = (r: SheetRef) => `https://docs.google.com/spreadsheets/d/${r.sheetId}/edit#gid=${r.gid}`;

/** RFC 4180 CSV: quoted fields, doubled quotes, line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = ""; rows.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

const NUMERIC = ["monthly_rent", "rooms", "size_sqm", "floor", "distance_to_university_minutes"] as const;
const BOOLEAN = ["furnished", "pets_allowed", "shelter_available", "brokerage_fee"] as const;
const TEXT = ["source", "source_url", "address", "city", "available_from", "contact_name", "contact_phone", "description"] as const;

function toNumber(v: string): number | null {
  const n = Number(v.replace(/[,₪\s]/g, ""));
  return v.trim() !== "" && Number.isFinite(n) ? n : null;
}
function toBool(v: string): boolean | null {
  const s = v.trim().toLowerCase();
  if (["true", "yes", "כן", "1"].includes(s)) return true;
  if (["false", "no", "לא", "0"].includes(s)) return false;
  return null;
}

/** One sheet row (by header name) in the discovery process's own field names. Empty cells stay unknown (null). */
export function rowToListing(header: string[], row: string[]): Record<string, unknown> {
  const cell = (name: string) => { const i = header.indexOf(name); return i < 0 ? "" : (row[i] ?? "").trim(); };
  const out: Record<string, unknown> = {};
  for (const k of TEXT) out[k] = cell(k) || null;
  for (const k of NUMERIC) out[k] = toNumber(cell(k));
  for (const k of BOOLEAN) out[k] = toBool(cell(k));
  const features = cell("features").split(/[,،\n]/).map((s) => s.trim()).filter(Boolean);
  out.features = features.length ? features : null;
  return out;
}

export async function getSheetConfig(userId: string): Promise<{ ref: SheetRef | null; lastSyncedAt: Date | null; status: SheetSyncStatus | null }> {
  const conn = await prisma.connection.findUnique({ where: { userId_provider: { userId, provider: "listings" } } });
  const ref = parseJson<SheetRef | null>(conn?.lastSyncCursor ?? null, null);
  const health = parseJson<{ sheet?: SheetSyncStatus }>(conn?.health ?? null, {});
  return { ref: ref?.sheetId ? ref : null, lastSyncedAt: conn?.lastSyncedAt ?? null, status: health.sheet ?? null };
}

export async function setSheetConfig(userId: string, ref: SheetRef | null): Promise<void> {
  const cursor = ref ? JSON.stringify(ref) : null;
  await prisma.connection.upsert({
    where: { userId_provider: { userId, provider: "listings" } },
    update: { lastSyncCursor: cursor, lastSyncedAt: null },
    create: { userId, provider: "listings", state: "needs_setup", lastSyncCursor: cursor },
  });
}

/**
 * Read the sheet and store rows that are not leads yet. Without `force` it runs at most once per
 * SHEET_SYNC_MIN_INTERVAL_MS, so it is safe to call from page loads and from the Mac agent's reports.
 * Never throws: a failure is recorded on the connection and shown on the Settings page.
 */
export async function syncSheet(userId: string, opts: { force?: boolean; fetchImpl?: typeof fetch } = {}): Promise<SheetSyncResult> {
  const conn = await prisma.connection.findUnique({ where: { userId_provider: { userId, provider: "listings" } } });
  const ref = parseJson<SheetRef | null>(conn?.lastSyncCursor ?? null, null);
  if (!conn || !ref?.sheetId) return { ran: false, reason: "not_configured" };
  if (!opts.force && conn.lastSyncedAt && Date.now() - conn.lastSyncedAt.getTime() < SHEET_SYNC_MIN_INTERVAL_MS) return { ran: false, reason: "throttled" };
  // claim the slot first, so parallel page loads do not all fetch
  await prisma.connection.update({ where: { id: conn.id }, data: { lastSyncedAt: new Date() } });

  const status: SheetSyncStatus = { at: new Date().toISOString(), rows: 0, created: 0, invalid: 0, error: null };
  try {
    const res = await (opts.fetchImpl ?? fetch)(sheetCsvUrl(ref), { redirect: "follow", headers: { accept: "text/csv" } });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.includes("csv")) throw new Error(res.status === 401 || res.status === 403 || type.includes("html") ? "הגיליון אינו פתוח לצפייה בקישור" : `קריאת הגיליון נכשלה (${res.status})`);
    const [header, ...rows] = parseCsv(await res.text());
    const cols = (header ?? []).map((h) => h.trim().toLowerCase());
    if (!cols.includes("address")) throw new Error("בגיליון חסרה עמודת address");
    const known = new Set((await prisma.listingLead.findMany({ where: { userId }, select: { dedupeKey: true } })).map((l) => l.dedupeKey));
    for (const row of rows.slice(0, MAX_ROWS)) {
      const listing = rowToListing(cols, row);
      if (!listing.address) continue; // a row without an address is not a listing
      status.rows++;
      const parsed = ListingExtractionSchema.safeParse(listing);
      if (!parsed.success) { status.invalid++; continue; }
      const key = leadDedupeKey(parsed.data);
      if (known.has(key)) continue;
      if (status.created >= MAX_NEW_PER_RUN) continue; // the rest is picked up by the next run
      const r = await intakeListing(userId, listing, { geocode: false });
      if (r.ok && r.created) status.created++;
      known.add(key);
    }
  } catch (e) {
    status.error = (e as Error).message.slice(0, 300);
  }
  const health = parseJson<Record<string, unknown>>(conn.health ?? null, {});
  await prisma.connection.update({
    where: { id: conn.id },
    data: {
      health: JSON.stringify({ ...health, sheet: status }),
      lastError: status.error,
      ...(status.error ? {} : { state: "connected" }),
    },
  });
  return { ran: true, ...status };
}
