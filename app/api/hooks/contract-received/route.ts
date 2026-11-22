import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { withUser } from "../../_lib";

/**
 * GET /api/hooks/contract-received — contract-processing hook for the future "contract analysis" module.
 * Returns candidates in stage CONTRACT_RECEIVED with the evidence messages. The contract engine is NOT
 * implemented here; this endpoint only exposes the stable boundary.
 */
export async function GET() {
  return withUser(async (userId) => {
    const rows = await prisma.candidate.findMany({ where: { userId, status: "CONTRACT_RECEIVED" }, include: { apartment: true, conversations: { include: { messages: { orderBy: { sentAt: "desc" }, take: 3 } } } } });
    return { module: "contract-analysis", status: "not_implemented", candidates: rows.map((c) => ({ candidate_id: c.id, apartment: c.apartment.address, recent_messages: c.conversations.flatMap((cv) => cv.messages.map((m) => ({ id: m.id, body: m.body, sent_at: m.sentAt }))) })) };
  });
}

export async function POST() {
  return NextResponse.json({ error: "not_implemented", hint: "The contract-analysis module will POST its results here in a future version." }, { status: 501 });
}
