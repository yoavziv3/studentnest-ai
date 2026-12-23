import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { keyRef } from "@/lib/integrations/agent-key";
import { intakeListing, ListingIntakeSchema } from "@/lib/listings/intake";
import { publishListing } from "@/lib/listings/shared";

/**
 * POST /api/integrations/listings/intake — the apartment-discovery process (a Make scenario) delivers one
 * extracted listing. Auth: `Authorization: Bearer sna_…` created on Settings → «איתור דירות». The key is
 * accepted here only; it cannot push messages, and message keys cannot deliver listings.
 * With the site owner's key the listing also enters the shared bank and reaches every account.
 * The listing becomes a lead the student sees under «דירות חדשות»; no CRM card is created until they choose it.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const conn = key.startsWith("sna_") ? await prisma.connection.findFirst({ where: { provider: "listings", secretRef: await keyRef(key) } }) : null;
  if (!conn) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = ListingIntakeSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "validation", issues: [{ path: "listing", message: "expected {\"listing\": …}" }] }, { status: 422 });
  // Make sends its own match_score inside listing; process 2 (outreach draft) decides from that score.
  const r = await intakeListing(conn.userId, body.data.listing, { alert: true, outreach: true });
  if (!r.ok) return NextResponse.json({ error: "validation", issues: r.issues }, { status: 422 });
  const { shared } = await publishListing(conn.userId, body.data.listing, "make");
  await prisma.connection.update({ where: { id: conn.id }, data: { state: "connected", lastError: null, health: JSON.stringify({ ok: true, state: "connected", lastReportAt: new Date().toISOString() }) } });
  return NextResponse.json({ ok: true, lead_id: r.leadId, created: r.created, state: r.state, match_score: r.score ?? null, outreach: r.outreach, shared });
}
