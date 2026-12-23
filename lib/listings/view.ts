import { normalizePhone } from "@/lib/crm/phone";
import type { LeadDetails } from "@/lib/listings/intake";
import { kmFromUniversity } from "@/lib/geo/geocode";
import type { Preferences } from "@/lib/listings/match";

/** A delivered listing as the UI shows it (plain data, safe to pass to client components). */
export interface LeadView {
  id: string;
  outreach?: LeadDetails["outreach"];
  state: "new" | "added" | "dismissed";
  candidateId: string | null;
  /** From the shared bank (every account has it), as opposed to a listing this student pasted. */
  shared: boolean;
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
  /** Minutes to the university as the listing itself states them. */
  distanceMinutes: number | null;
  lat: number | null;
  lng: number | null;
  /** Straight-line distance from the university, computed from the street-level position. Null when the address was not located. */
  distanceKm: number | null;
  /** The position lookup has not completed yet (new lead, or the geocoder was unreachable). */
  geoPending: boolean;
  contactName: string | null;
  contactPhone: string | null;
  phoneRecognized: boolean;
  tags: string[];
  description: string | null;
  createdAt: string;
  /** 0–100 from the student's preferences (computed in code); null until preferences are saved. */
  matchScore: number | null;
  matchDetail: { budget: number; rooms: number; distance: number } | null;
}

interface LeadRow {
  id: string; state: string; candidateId: string | null; source: string | null; sourceUrl: string | null; address: string; city: string | null;
  monthlyRent: number | null; roomCount: number | null; sqm: number | null; furnished: boolean | null; contactName: string | null;
  contactPhone: string | null; details: string | null; description: string | null; createdAt: Date; lat?: number | null; lng?: number | null; geoStatus?: string | null;
  matchScore?: number | null; matchDetail?: string | null; sharedId?: string | null;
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
    outreach: d.outreach,
    id: l.id, state: l.state === "added" || l.state === "dismissed" ? l.state : "new", candidateId: l.candidateId, shared: Boolean(l.sharedId), source: l.source, sourceUrl: l.sourceUrl,
    address: l.address, city: l.city, monthlyRent: l.monthlyRent, roomCount: l.roomCount, sqm: l.sqm, furnished: l.furnished,
    petsAllowed: d.pets_allowed ?? null, shelter: d.shelter_available ?? null, brokerageFee: d.brokerage_fee ?? null,
    distanceMinutes: d.distance_to_university_minutes ?? null,
    geoPending: l.geoStatus == null || l.geoStatus === "error",
    lat: l.lat ?? null, lng: l.lng ?? null, distanceKm: l.lat != null && l.lng != null ? kmFromUniversity({ lat: l.lat, lng: l.lng }) : null,
    contactName: l.contactName, contactPhone: l.contactPhone, phoneRecognized: Boolean(normalizePhone(l.contactPhone)),
    tags, description: l.description, createdAt: l.createdAt.toISOString(),
    matchScore: l.matchScore ?? null, matchDetail: l.matchDetail ? JSON.parse(l.matchDetail) : null,
  };
}

/** Slider bounds. A thumb resting on an end of the scale means "no limit on this side". */
export const RENT_SCALE = { min: 1000, max: 6000, step: 100 };
export const ROOMS_SCALE = { min: 1, max: 5, step: 0.5 };
export const DISTANCE_SCALE = { min: 5, max: 60, step: 5 }; // walking minutes; max = any distance
export const THRESHOLD_SCALE = { min: 0, max: 100, step: 10 };
/** Walking pace (5 km/h) that turns the straight-line map distance into minutes when the listing states none. */
export const WALK_MINUTES_PER_KM = 12;

/** Minutes to the university: what the listing states, otherwise an estimate from the map. Null when neither is known. */
export function walkMinutes(l: Pick<LeadView, "distanceMinutes" | "distanceKm">): number | null {
  if (l.distanceMinutes != null) return l.distanceMinutes;
  return l.distanceKm != null ? Math.round(l.distanceKm * WALK_MINUTES_PER_KM) : null;
}
export interface LeadFilter {
  query: string;
  minRent: number | null;
  maxRent: number | null;
  minRooms: number | null;
  maxRooms: number | null;
  /** Walking minutes to the university. */
  maxDistanceMinutes: number | null;
  includeUnknownDistance: boolean;
  furnished: boolean;
  petsAllowed: boolean;
  shelter: boolean;
  noBrokerage: boolean;
  showDismissed: boolean;
  sort: "newest" | "priceAsc" | "priceDesc" | "match";
}

export const EMPTY_FILTER: LeadFilter = { query: "", minRent: null, maxRent: null, minRooms: null, maxRooms: null, maxDistanceMinutes: null, includeUnknownDistance: true, furnished: false, petsAllowed: false, shelter: false, noBrokerage: false, showDismissed: false, sort: "newest" };

/**
 * Deterministic filtering. A listing whose value is unknown never passes a filter that asks for that value
 * (an unknown rent is not "under 3,000"); the one exception is distance, where the user chooses, because
 * a listing that states no minutes and was not located on the map has no distance.
 */
export function filterLeads(leads: LeadView[], f: LeadFilter): LeadView[] {
  const q = f.query.trim().toLowerCase();
  const out = leads.filter((l) => {
    if (l.state === "dismissed" && !f.showDismissed) return false;
    if (q && !`${l.address} ${l.city ?? ""} ${l.description ?? ""}`.toLowerCase().includes(q)) return false;
    if (f.minRent != null && (l.monthlyRent == null || l.monthlyRent < f.minRent)) return false;
    if (f.maxRent != null && (l.monthlyRent == null || l.monthlyRent > f.maxRent)) return false;
    if (f.minRooms != null && (l.roomCount == null || l.roomCount < f.minRooms)) return false;
    if (f.maxRooms != null && (l.roomCount == null || l.roomCount > f.maxRooms)) return false;
    if (f.maxDistanceMinutes != null) {
      const minutes = walkMinutes(l);
      if (minutes == null) { if (!f.includeUnknownDistance) return false; }
      else if (minutes > f.maxDistanceMinutes) return false;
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
  else if (f.sort === "match") out.sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1) || b.createdAt.localeCompare(a.createdAt));
  else out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return out;
}

/**
 * The search sliders are also the student's saved preferences (process 1): the highest rent, the fewest
 * rooms and the longest walk feed the match score. A thumb on "no limit" is stored as the widest value
 * the preferences accept, so every listing that states the value gets the points for it.
 */
type ScoredPreferences = Pick<Preferences, "maxRent" | "desiredRooms" | "maxDistanceMinutes">;
export const NO_LIMIT: ScoredPreferences = { maxRent: 20000, desiredRooms: 1, maxDistanceMinutes: 120 };

export function preferencesFromFilter(f: Pick<LeadFilter, "maxRent" | "minRooms" | "maxDistanceMinutes">): ScoredPreferences {
  return { maxRent: f.maxRent ?? NO_LIMIT.maxRent, desiredRooms: f.minRooms ?? NO_LIMIT.desiredRooms, maxDistanceMinutes: f.maxDistanceMinutes ?? NO_LIMIT.maxDistanceMinutes };
}

/** The filter a visit starts with: the saved preferences on the sliders, everything else open. */
export function filterFromPreferences(p: ScoredPreferences | null): LeadFilter {
  if (!p) return EMPTY_FILTER;
  return {
    ...EMPTY_FILTER,
    maxRent: p.maxRent >= RENT_SCALE.max ? null : Math.max(p.maxRent, RENT_SCALE.min),
    minRooms: p.desiredRooms <= ROOMS_SCALE.min ? null : Math.min(p.desiredRooms, ROOMS_SCALE.max),
    maxDistanceMinutes: p.maxDistanceMinutes >= DISTANCE_SCALE.max ? null : Math.max(p.maxDistanceMinutes, DISTANCE_SCALE.min),
  };
}
