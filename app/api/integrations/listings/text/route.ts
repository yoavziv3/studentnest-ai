import { z } from "zod";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { keyRef } from "@/lib/integrations/agent-key";
import { publishListing } from "@/lib/listings/shared";
import { LISTING_TEXT_MAX, processListingText } from "@/lib/listings/process";

/**
 * POST /api/integrations/listings/text — process 1's trigger, the same as the scenario's "New Listing" webhook:
 * a listing's free text arrives and the site runs the whole process (AI extraction, checks, dedupe, score, alert).
 * Auth: the «איתור דירות» key (`Authorization: Bearer sna_…`) from Settings.
 */
const Body = z.object({
  listing_text: z.string().trim().min(20).max(LISTING_TEXT_MAX),
  source: z.string().trim().max(100).nullable().optional(),
  source_url: z.string().trim().url().max(1000).nullable().optional(),
});

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const conn = key.startsWith("sna_") ? await prisma.connection.findFirst({ where: { provider: "listings", secretRef: await keyRef(key) } }) : null;
  if (!conn) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "validation", issues: body.error.issues.slice(0, 5).map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 422 });
  const r = await processListingText(conn.userId, { text: body.data.listing_text, source: body.data.source, sourceUrl: body.data.source_url }, { trigger: "webhook" });
  if (r.status === "error") return NextResponse.json({ error: "process", message: r.error, run_id: r.runId }, { status: 502 });
  if (r.status === "invalid") return NextResponse.json({ ok: false, status: "invalid", missing: r.missing, run_id: r.runId }, { status: 422 });
  const { shared } = await publishListing(conn.userId, r.listing, "make"); // the site owner's key feeds every account
  return NextResponse.json({
    ok: true, shared, status: r.status, lead_id: r.leadId, run_id: r.runId,
    match_score: r.status === "created" ? r.score : undefined,
    alert: r.status === "created" ? r.alert : undefined,
    dropped_fields: r.corrections.map((c) => c.field),
  });
}
