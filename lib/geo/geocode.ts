/**
 * Address → position, using OpenStreetMap's public geocoder (no key). Results are limited to the Be'er Sheva area
 * and are street-level: OSM has no house numbers there, so a point marks the street, not the building.
 */
export const UNIVERSITY = { lat: 31.26312, lng: 34.80223, name: "אוניברסיטת בן-גוריון בנגב" };
const AREA = { west: 34.7, east: 34.9, south: 31.18, north: 31.33 };

export interface GeoPoint { lat: number; lng: number }
export type GeoResult = { status: "ok"; point: GeoPoint } | { status: "not_found" } | { status: "error" };

export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const kmFromUniversity = (p: GeoPoint) => Math.round(distanceKm(p, UNIVERSITY) * 10) / 10;

/** Progressively simpler spellings of the same address: as written, without the house number, without a street-type word. */
export function addressVariants(address: string): string[] {
  const clean = address.replace(/[,;].*$/, "").replace(/\s+/g, " ").trim();
  const noNumber = clean.replace(/\s+\d+[א-ת]?(\/\d+)?$/, "").trim();
  const noPrefix = noNumber.replace(/^(רחוב|רח['׳]?|שדרות|שד['׳]?|סמטת|סמ['׳]?|דרך|כיכר)\s+/, "").trim();
  return [...new Set([clean, noNumber, noPrefix])].filter((v) => v.length >= 2);
}

const inArea = (p: GeoPoint) => p.lng >= AREA.west && p.lng <= AREA.east && p.lat >= AREA.south && p.lat <= AREA.north;

async function search(q: string): Promise<GeoPoint | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({ q, format: "jsonv2", limit: "1", countrycodes: "il", viewbox: `${AREA.west},${AREA.north},${AREA.east},${AREA.south}`, bounded: "1" }).toString();
  const res = await fetch(url, { headers: { "User-Agent": "apartment-crm/1.0", "Accept-Language": "he" } });
  if (!res.ok) throw new Error(`geocoder HTTP ${res.status}`);
  const rows = (await res.json()) as { lat: string; lon: string }[];
  if (!rows.length) return null;
  const p = { lat: Number(rows[0].lat), lng: Number(rows[0].lon) };
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) && inArea(p) ? p : null;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The geocoder allows one request per second, so variants are tried with a pause between them. */
export async function geocodeAddress(address: string, city?: string | null): Promise<GeoResult> {
  const town = city?.trim() || "באר שבע";
  try {
    const variants = addressVariants(address);
    for (let i = 0; i < variants.length; i++) {
      if (i > 0) await pause(1100);
      const point = await search(`${variants[i]}, ${town}`);
      if (point) return { status: "ok", point };
    }
    return { status: "not_found" };
  } catch {
    return { status: "error" };
  }
}
