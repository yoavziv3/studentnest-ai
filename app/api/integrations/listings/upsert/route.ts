import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { logAudit } from "@/lib/crm/service";
import { withUser } from "../../../_lib";

/**
 * POST /api/integrations/listings/upsert — contract for the future "listing extraction" module.
 * Upserts a global apartment by (listing_source, listing_url) and optionally adds it to the
 * signed-in user's pipeline as SAVED. Idempotent.
 */
export const ListingUpsertSchema = z.object({
  listing_source: z.string().min(1),
  listing_url: z.string().url(),
  address: z.string().min(2),
  neighborhood: z.string().optional(),
  monthly_rent: z.number().int().positive().optional(),
  room_count: z.number().positive().optional(),
  sqm: z.number().int().positive().optional(),
  furnished: z.boolean().optional(),
  description: z.string().optional(),
  image_url: z.string().url().optional(),
  landlord: z.object({ name: z.string(), phone: z.string().optional(), email: z.string().optional() }).optional(),
  add_to_pipeline: z.boolean().default(false),
});

export async function POST(req: Request) {
  const json = await req.json().catch(() => null);
  const parsed = ListingUpsertSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "validation", issues: parsed.error.issues }, { status: 422 });
  const d = parsed.data;
  return withUser(async (userId) => {
    const existing = await prisma.apartment.findFirst({ where: { listingSource: d.listing_source, listingUrl: d.listing_url } });
    const data = { address: d.address, neighborhood: d.neighborhood, monthlyRent: d.monthly_rent, roomCount: d.room_count, sqm: d.sqm, furnished: d.furnished ?? false, description: d.description, imageUrl: d.image_url, listingSource: d.listing_source, listingUrl: d.listing_url };
    const apt = existing ? await prisma.apartment.update({ where: { id: existing.id }, data }) : await prisma.apartment.create({ data });
    let candidateId: string | null = null;
    if (d.add_to_pipeline) {
      const cand = await prisma.candidate.upsert({ where: { userId_apartmentId: { userId, apartmentId: apt.id } }, update: {}, create: { userId, apartmentId: apt.id, status: "SAVED", contacts: d.landlord ? { create: { name: d.landlord.name, phoneE164: d.landlord.phone ?? null, email: d.landlord.email ?? null } } : undefined } });
      candidateId = cand.id;
      await logAudit(cand.id, "system", "candidate", `הדירה נוספה למעקב ממודול איתור הדירות (${d.listing_source})`);
    }
    return { apartment_id: apt.id, candidate_id: candidateId, created: !existing };
  });
}
