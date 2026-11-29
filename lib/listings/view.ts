import { normalizePhone } from "@/lib/crm/phone";
import type { LeadDetails } from "@/lib/listings/intake";

/** A delivered listing as the UI shows it (plain data, safe to pass to client components). */
export interface LeadView {
  id: string;
  state: "new" | "added" | "dismissed";
  candidateId: string | null;
  source: string | null;
  sourceUrl: string | null;
  address: string;
  city: string | null;
  monthlyRent: number | null;
  roomCount: number | null;
  sqm: number | null;
  furnished: boolean | null;
  petsAllowed: boolean | null;
  shelter: boolean | null;
  brokerageFee: boolean | null;
  distanceMinutes: number | null;
  contactName: string | null;
  contactPhone: string | null;
  phoneRecognized: boolean;
  tags: string[];
  description: string | null;
  createdAt: string;
}

interface LeadRow {
  id: string; state: string; candidateId: string | null; source: string | null; sourceUrl: string | null; address: string; city: string | null;
  monthlyRent: number | null; roomCount: number | null; sqm: number | null; furnished: boolean | null; contactName: string | null;
  contactPhone: string | null; details: string | null; description: string | null; createdAt: Date;
}

export function toLeadView(l: LeadRow): LeadView {
  const d = JSON.parse(l.details ?? "{}") as LeadDetails;
  const tags = [
    l.furnished === true ? "מרוהטת" : null,
    d.floor != null ? (d.floor === 0 ? "קומת קרקע" : `קומה ${d.floor}`) : null,
    d.available_from ? `כניסה ${d.available_from}` : null,
    d.distance_to_university_minutes != null ? `${d.distance_to_university_minutes} דק׳ לאוניברסיטה` : null,
    d.pets_allowed === true ? "מותר בעלי חיים" : d.pets_allowed === false ? "ללא בעלי חיים" : null,
    d.shelter_available === true ? "מקלט/ממ״ד" : null,
    d.brokerage_fee === false ? "ללא תיווך" : d.brokerage_fee === true ? "דמי תיווך" : null,
  ].filter((t): t is string => Boolean(t));
  return {
    id: l.id, state: l.state === "added" || l.state === "dismissed" ? l.state : "new", candidateId: l.candidateId, source: l.source, sourceUrl: l.sourceUrl,
    address: l.address, city: l.city, monthlyRent: l.monthlyRent, roomCount: l.roomCount, sqm: l.sqm, furnished: l.furnished,
    petsAllowed: d.pets_allowed ?? null, shelter: d.shelter_available ?? null, brokerageFee: d.brokerage_fee ?? null,
    distanceMinutes: d.distance_to_university_minutes ?? null,
    contactName: l.contactName, contactPhone: l.contactPhone, phoneRecognized: Boolean(normalizePhone(l.contactPhone)),
    tags, description: l.description, createdAt: l.createdAt.toISOString(),
  };
}

export type RoomBucket = 1 | 2 | 3 | 4;
export interface LeadFilter {
  query: string;
  minRent: number | null;
  maxRent: number | null;
  rooms: RoomBucket[]; // 4 means "4 and up"; 2 covers 2 and 2.5
  maxDistance: number | null;
  includeUnknownDistance: boolean;
  furnished: boolean;
  petsAllowed: boolean;
  shelter: boolean;
  noBrokerage: boolean;
  showDismissed: boolean;
  sort: "newest" | "priceAsc" | "priceDesc";
}

export const EMPTY_FILTER: LeadFilter = { query: "", minRent: null, maxRent: null, rooms: [], maxDistance: null, includeUnknownDistance: true, furnished: false, petsAllowed: false, shelter: false, noBrokerage: false, showDismissed: false, sort: "newest" };

/**
 * Deterministic filtering. A listing whose value is unknown never passes a filter that asks for that value
 * (an unknown rent is not "under 3,000"); the one exception is distance, where the user chooses, because most
 * listings say "close to the university" without a number.
 */
export function filterLeads(leads: LeadView[], f: LeadFilter): LeadView[] {
  const q = f.query.trim().toLowerCase();
  const out = leads.filter((l) => {
    if (l.state === "dismissed" && !f.showDismissed) return false;
    if (q && !`${l.address} ${l.city ?? ""} ${l.description ?? ""}`.toLowerCase().includes(q)) return false;
    if (f.minRent != null && (l.monthlyRent == null || l.monthlyRent < f.minRent)) return false;
    if (f.maxRent != null && (l.monthlyRent == null || l.monthlyRent > f.maxRent)) return false;
    if (f.rooms.length) {
      if (l.roomCount == null) return false;
      const bucket = Math.min(4, Math.max(1, Math.floor(l.roomCount))) as RoomBucket;
      if (!f.rooms.includes(bucket)) return false;
    }
    if (f.maxDistance != null) {
      if (l.distanceMinutes == null) { if (!f.includeUnknownDistance) return false; }
      else if (l.distanceMinutes > f.maxDistance) return false;
    }
    if (f.furnished && l.furnished !== true) return false;
    if (f.petsAllowed && l.petsAllowed !== true) return false;
    if (f.shelter && l.shelter !== true) return false;
    if (f.noBrokerage && l.brokerageFee !== false) return false;
    return true;
  });
  const price = (l: LeadView, missing: number) => l.monthlyRent ?? missing;
  if (f.sort === "priceAsc") out.sort((a, b) => price(a, Infinity) - price(b, Infinity));
  else if (f.sort === "priceDesc") out.sort((a, b) => price(b, -Infinity) - price(a, -Infinity));
  else out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return out;
}
