import { prisma } from "@/lib/db";
import { coerceExtraction } from "@/lib/integrations/push";
import { geocodePointOf, intakeListing, leadDedupeKey, ListingExtractionSchema, type ListingExtraction } from "@/lib/listings/intake";

/**
 * The shared listing bank. Listings that arrive from the discovery process (its Google Sheet, or Make) are kept
 * once here and reach every account; a listing a student pastes stays in that student's account only.
 *
 * Every account has its own copy of a shared listing (a ListingLead), because the score, the draft, "not
 * relevant" and tracking are personal. Only the site owner's sheet and key feed the bank: another account's
 * sources, if it connects any, stay private to it, so one account cannot plant listings in the others.
 */
export type SharedOrigin = "sheet" | "make";
type SharedRow = NonNullable<Awaited<ReturnType<typeof prisma.sharedListing.findUnique>>>;

const MAX_PULL = 40; // new copies per page load; the rest arrive on the next one
const MAX_DELIVER = 10; // accounts that get an alert and a draft at once; the others get the listing on their next visit

/** The site owner is the first account that was opened. */
export async function siteOwnerId(): Promise<string | null> {
  return (await prisma.user.findFirst({ orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true } }))?.id ?? null;
}

/** Put one validated listing in the bank (once per dedupe key) and tie the owner's own copy to it. */
export async function shareListing(ownerId: string, x: ListingExtraction, origin: SharedOrigin): Promise<{ row: SharedRow; created: boolean }> {
  const dedupeKey = leadDedupeKey(x);
  const existing = await prisma.sharedListing.findUnique({ where: { dedupeKey } });
  const own = await prisma.listingLead.findUnique({ where: { userId_dedupeKey: { userId: ownerId, dedupeKey } } });
  // the delivered match_score belongs to one student's preferences, so it is not part of the shared listing
  const listing = JSON.stringify({ ...x, match_score: undefined });
  const row = existing ?? await prisma.sharedListing.create({ data: { dedupeKey, origin, listing, ...(own ? { ...geocodePointOf(own), createdAt: own.createdAt } : {}) } });
  if (own && !own.sharedId) await prisma.listingLead.update({ where: { id: own.id }, data: { sharedId: row.id } });
  return { row, created: !existing };
}

/** One account's copy of a shared listing. False when the account already has this listing (from any source). */
async function copyTo(userId: string, row: SharedRow, opts: { announce: boolean }): Promise<boolean> {
  try {
    const r = await intakeListing(userId, JSON.parse(row.listing), { geocode: false, shared: row, alert: opts.announce, outreach: opts.announce, outreachScore: "site" });
    return r.ok && r.created;
  } catch (e) {
    // two page loads may copy the same listing at once; the unique key keeps one of them
    if ((e as { code?: string }).code !== "P2002") console.error("shared listing copy failed", (e as Error).message);
    return false;
  }
}

/** Copy the shared listings this account does not have yet (a new account gets everything collected so far). */
export async function pullShared(userId: string): Promise<number> {
  const [bank, own] = await Promise.all([
    prisma.sharedListing.findMany({ select: { id: true, dedupeKey: true }, orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.listingLead.findMany({ where: { userId }, select: { dedupeKey: true } }),
  ]);
  const known = new Set(own.map((l) => l.dedupeKey));
  const missing = bank.filter((s) => !known.has(s.dedupeKey)).slice(0, MAX_PULL).map((s) => s.id);
  if (missing.length === 0) return 0;
  let added = 0;
  // no alerts or drafts here: these are listings that were collected earlier
  for (const row of await prisma.sharedListing.findMany({ where: { id: { in: missing } } })) if (await copyTo(userId, row, { announce: false })) added++;
  return added;
}

/**
 * A listing delivered with the owner's key: into the bank, and at once to the accounts that said what they are
 * looking for, each with its own score, alert and draft. Never throws: the owner's delivery already succeeded.
 */
export async function publishListing(ownerId: string, listing: unknown, origin: SharedOrigin): Promise<{ shared: boolean; delivered: number }> {
  try {
    if ((await siteOwnerId()) !== ownerId) return { shared: false, delivered: 0 };
    const x = ListingExtractionSchema.safeParse(coerceExtraction(listing));
    if (!x.success) return { shared: false, delivered: 0 };
    const { row, created } = await shareListing(ownerId, x.data, origin);
    if (!created) return { shared: true, delivered: 0 };
    let delivered = 0;
    const others = await prisma.searchPreference.findMany({ where: { userId: { not: ownerId } }, select: { userId: true }, take: MAX_DELIVER });
    for (const o of others) if (await copyTo(o.userId, row, { announce: true })) delivered++;
    return { shared: true, delivered };
  } catch (e) {
    console.error("publishing a listing failed", (e as Error).message);
    return { shared: false, delivered: 0 };
  }
}
