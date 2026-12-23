import { z } from "zod";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/crm/service";
import { normalizePhone } from "@/lib/crm/phone";
import { initialStatus } from "@/lib/crm/status";
import { coerceExtraction } from "@/lib/integrations/push";
import { geocodeAddress } from "@/lib/geo/geocode";
import { alertIfMatch, getPreferences, scoreLead, type AlertResult } from "@/lib/listings/score";
import { normalizeLocation, prepareOutreach, type Outreach } from "./outreach-rules";
import { outreachModel } from "./outreach-model";

/**
 * Output contract of the apartment-discovery process (Make scenario "POC BGU YMM", data structure
 * ApartmentExtraction). Field names are theirs on purpose: the scenario forwards its AI answer unchanged.
 * Missing information arrives as null; nothing here is guessed.
 */
const num = z.number().finite().nullable().optional();
const bool = z.boolean().nullable().optional();
const text = z.string().trim().max(5000).nullable().optional();
export const ListingExtractionSchema = z.object({
  match_score: z.unknown().optional(),
  source: text,
  source_url: text,
  address: z.string().trim().min(2).max(300),
  city: text,
  monthly_rent: num,
  rooms: num,
  size_sqm: num,
  floor: num,
  furnished: bool,
  pets_allowed: bool,
  shelter_available: bool,
  brokerage_fee: bool,
  available_from: text,
  distance_to_university_minutes: num,
  contact_name: text,
  contact_phone: text,
  features: z.array(z.string()).nullable().optional(),
  description: z.string().max(20000).nullable().optional(),
});
export type ListingExtraction = z.infer<typeof ListingExtractionSchema>;

/** `listing` may be the parsed object or the model's answer as text (what Make's AI module returns). */
export const ListingIntakeSchema = z.object({ listing: z.unknown() });

export interface LeadDetails {
  outreach?: Outreach;
  floor?: number | null;
  pets_allowed?: boolean | null;
  shelter_available?: boolean | null;
  brokerage_fee?: boolean | null;
  available_from?: string | null;
  distance_to_university_minutes?: number | null;
  features?: string[];
}

const normAddress = (a: string) => a.trim().replace(/\s+/g, " ").toLowerCase();

/** Same idea as the discovery process's own key (address|phone); a listing URL wins when there is one. */
export function leadDedupeKey(x: Pick<ListingExtraction, "source_url" | "address" | "contact_phone">): string {
  if (x.source_url) return `url:${x.source_url.trim()}`;
  const phone = normalizePhone(x.contact_phone) ?? (x.contact_phone ?? "").replace(/\D/g, "");
  return `addr:${normAddress(x.address)}|${phone}`;
}

const positiveInt = (n: number | null | undefined) => (typeof n === "number" && n > 0 ? Math.round(n) : null);

/** What a copy takes from the shared listing beyond its text: the position and when it was collected. */
export interface SharedSource { id: string; lat: number | null; lng: number | null; geoStatus: string | null; createdAt: Date }
export const geocodePointOf = (l: { lat: number | null; lng: number | null; geoStatus: string | null }) => ({ lat: l.lat, lng: l.lng, geoStatus: l.geoStatus });

export type IntakeResult =
  | { ok: true; leadId: string; created: boolean; state: string; score?: number | null; alert?: AlertResult | null; outreach: Outreach | null }
  | { ok: false; issues: { path: string; message: string }[] };

/**
 * Validate one delivered listing and store it as a lead. Re-delivery of the same listing changes nothing.
 * `outreach` runs process 2 (a draft message to the landlord). Its score is `listing.match_score` as delivered
 * (Make), unless `outreachScore` gives the score this site computed (process 1 run inside the site).
 * `shared` marks the lead as this account's copy of a listing from the shared bank (lib/listings/shared.ts).
 */
export async function intakeListing(userId: string, listing: unknown, opts: { shared?: SharedSource; geocode?: boolean; alert?: boolean; fetchImpl?: typeof fetch; outreach?: boolean; outreachScore?: "listing" | "site" } = {}): Promise<IntakeResult> {
  const parsed = ListingExtractionSchema.safeParse(coerceExtraction(listing));
  if (!parsed.success) return { ok: false, issues: parsed.error.issues.slice(0, 8).map((i) => ({ path: i.path.join("."), message: i.message })) };
  const x = parsed.data;
  const dedupeKey = leadDedupeKey(x);
  const existing = await prisma.listingLead.findUnique({ where: { userId_dedupeKey: { userId, dedupeKey } } });
  if (existing) return { ok: true, leadId: existing.id, created: false, state: existing.state,
    outreach: (JSON.parse(existing.details ?? "{}") as LeadDetails).outreach ?? null };
  const details: LeadDetails = {
    floor: x.floor ?? null,
    pets_allowed: x.pets_allowed ?? null,
    shelter_available: x.shelter_available ?? null,
    brokerage_fee: x.brokerage_fee ?? null,
    available_from: x.available_from ?? null,
    distance_to_university_minutes: x.distance_to_university_minutes ?? null,
    features: x.features ?? [],
  };
  const lead = await prisma.listingLead.create({
    data: {
      userId, dedupeKey,
      source: x.source ?? null,
      sourceUrl: x.source_url ?? null,
      address: x.address,
      city: x.city ?? null,
      monthlyRent: positiveInt(x.monthly_rent),
      roomCount: typeof x.rooms === "number" && x.rooms > 0 ? x.rooms : null,
      sqm: positiveInt(x.size_sqm),
      furnished: x.furnished ?? null,
      contactName: x.contact_name ?? null,
      contactPhone: normalizePhone(x.contact_phone) ?? x.contact_phone ?? null,
      details: JSON.stringify(details),
      description: x.description ?? null,
      ...(opts.shared ? { sharedId: opts.shared.id, ...geocodePointOf(opts.shared), createdAt: opts.shared.createdAt } : {}),
    },
  });
  const match = await scoreLead(lead, await getPreferences(userId));
  if (opts.outreach) {
    const source = opts.outreachScore === "site" ? { ...x, match_score: match?.score ?? null } : x;
    const city = normalizeLocation(x.city);
    const address = normalizeLocation(x.address);
    details.outreach = await prepareOutreach(source, async () => {
      const otherLeads = await prisma.listingLead.findMany({
        where: { userId, id: { not: lead.id } },
        select: { address: true, city: true },
      });
      return otherLeads.some((other) => normalizeLocation(other.address) === address &&
        (!city || !other.city || normalizeLocation(other.city) === city));
    }, outreachModel());
    await prisma.listingLead.update({
      where: { id: lead.id }, data: { details: JSON.stringify(details) },
    });
  }
  if (opts.geocode !== false) await geocodeLead(lead.id); // the sheet sync leaves positions to the map page's backfill
  const alert = opts.alert ? await alertIfMatch(userId, lead.id, { fetchImpl: opts.fetchImpl }) : null;
  return { ok: true, leadId: lead.id, created: true, state: lead.state, score: match?.score ?? null, alert, outreach: details.outreach ?? null };
}

/** Look up a lead's position once. "error" (service unreachable) is left for a later retry; "not_found" is final. */
export async function geocodeLead(leadId: string): Promise<"ok" | "not_found" | "error" | "skipped"> {
  const lead = await prisma.listingLead.findUnique({ where: { id: leadId }, select: { address: true, city: true, geoStatus: true, sharedId: true } });
  if (!lead || lead.geoStatus === "ok" || lead.geoStatus === "not_found") return "skipped";
  if (process.env.GEOCODING === "off") return "skipped";
  const r = await geocodeAddress(lead.address, lead.city);
  const data = r.status === "ok" ? { lat: r.point.lat, lng: r.point.lng, geoStatus: "ok" } : { geoStatus: r.status };
  await prisma.listingLead.update({ where: { id: leadId }, data });
  if (lead.sharedId) { // one lookup serves the bank and every account's copy
    await prisma.sharedListing.updateMany({ where: { id: lead.sharedId }, data });
    await prisma.listingLead.updateMany({ where: { sharedId: lead.sharedId, OR: [{ geoStatus: null }, { geoStatus: "error" }] }, data });
  }
  return r.status;
}

/** Fill in positions that are still missing (older leads, or a geocoder outage). A few per call, one request per second. */
export async function geocodePending(userId: string, limit = 4): Promise<{ done: number; remaining: number }> {
  const where = { userId, OR: [{ geoStatus: null }, { geoStatus: "error" }] };
  const pending = await prisma.listingLead.findMany({ where, select: { id: true }, orderBy: { createdAt: "desc" }, take: limit });
  let done = 0;
  for (let i = 0; i < pending.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1100));
    const s = await geocodeLead(pending[i].id);
    if (s === "ok" || s === "not_found") done++;
    if (s === "error") break; // service is down; try again another time
  }
  return { done, remaining: (await prisma.listingLead.count({ where })) };
}

const yesNo = (v: boolean | null | undefined, yes: string, no: string) => (v === true ? yes : v === false ? no : null);

/** Facts that have no column on the apartment become readable note lines on the card. */
export function leadNotes(d: LeadDetails): string | null {
  const lines = [
    d.floor != null ? `קומה: ${d.floor === 0 ? "קרקע" : d.floor}` : null,
    d.available_from ? `כניסה: ${d.available_from}` : null,
    d.distance_to_university_minutes != null ? `מרחק מהאוניברסיטה: ${d.distance_to_university_minutes} דקות` : null,
    yesNo(d.pets_allowed, "מותר בעלי חיים", "אסור בעלי חיים"),
    yesNo(d.shelter_available, "יש מקלט/ממ״ד", "אין מקלט/ממ״ד"),
    yesNo(d.brokerage_fee, "כרוך בדמי תיווך", "ללא תיווך"),
    d.features?.length ? `מאפיינים: ${d.features.join(", ")}` : null,
  ].filter(Boolean);
  return lines.length ? `מתוך המודעה:\n${lines.join("\n")}` : null;
}

/** The student chose this listing: create the apartment, the card (SAVED, or NEEDS_CONTACT without a real phone) and the landlord contact. Idempotent. */
export async function addLeadToPipeline(userId: string, leadId: string): Promise<{ candidateId: string } | { error: string }> {
  const lead = await prisma.listingLead.findFirst({ where: { id: leadId, userId } });
  if (!lead) return { error: "המודעה לא נמצאה" };
  if (lead.state === "added" && lead.candidateId) return { candidateId: lead.candidateId };
  const details = JSON.parse(lead.details ?? "{}") as LeadDetails;
  const phone = normalizePhone(lead.contactPhone);
  const apt = await prisma.apartment.create({
    data: {
      address: lead.address,
      city: lead.city ?? undefined,
      monthlyRent: lead.monthlyRent,
      roomCount: lead.roomCount,
      sqm: lead.sqm,
      furnished: lead.furnished ?? false,
      listingSource: lead.source ?? "איתור דירות",
      listingUrl: lead.sourceUrl,
      description: lead.description,
    },
  });
  const cand = await prisma.candidate.create({
    data: {
      userId, apartmentId: apt.id, status: initialStatus(phone), notes: [leadNotes(details), details.outreach?.draft ? `טיוטת פנייה לאישור:\n${details.outreach.edited ?? details.outreach.draft}` : null].filter(Boolean).join("\n\n") || null,
      contacts: lead.contactName || phone ? { create: { name: lead.contactName ?? "בעל הדירה", phoneE164: phone } } : undefined,
    },
  });
  await prisma.listingLead.update({ where: { id: lead.id }, data: { state: "added", candidateId: cand.id } });
  await logAudit(cand.id, "user", "candidate", "הדירה נוספה למעקב מתוך מודעה שהגיעה מתהליך איתור הדירות", { leadId: lead.id, phoneRecognized: Boolean(phone) });
  return { candidateId: cand.id };
}
