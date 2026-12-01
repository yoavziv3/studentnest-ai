import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { PushPayloadSchema, PushProvider } from "@/lib/integrations/push";
import { autoApproveChats, connectionForAgentKey } from "@/lib/ingestion/agent-auth";
import { runIngestion } from "@/lib/ingestion/pipeline";
import { syncSheet } from "@/lib/listings/sheet-sync";

/**
 * POST /api/ingest/webhook — push ingestion for the Mac agent (and any future push source).
 * Auth: `Authorization: Bearer sna_…` (key generated on the Settings page, stored hashed).
 * Only chats the user approved on the Settings page are processed; others are reported back as notAllowlisted.
 */
export async function POST(req: Request) {
  const conn = await connectionForAgentKey(req);
  if (!conn) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const json = await req.json().catch(() => null);
  const parsed = PushPayloadSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "validation", issues: parsed.error.issues.slice(0, 5) }, { status: 422 });

  // WhatsApp: a chat is read only from the moment its apartment was added on the site. The agent already
  // filters on the Mac; this is the same rule enforced again here, so an older or misconfigured agent
  // cannot store earlier (personal) history.
  let tooOld = 0;
  if (conn.provider === "mac_whatsapp" && parsed.data.messages.length) {
    await autoApproveChats(conn.userId, conn.id, parsed.data.chats);
    const allow = await prisma.chatAllowlist.findMany({ where: { connectionId: conn.id, candidateId: { not: null } }, select: { externalChatId: true, candidateId: true } });
    const cands = await prisma.candidate.findMany({ where: { userId: conn.userId, id: { in: allow.map((a) => a.candidateId!) } }, select: { id: true, createdAt: true } });
    const addedAt = new Map(allow.map((a) => [a.externalChatId, cands.find((c) => c.id === a.candidateId)?.createdAt.getTime()]));
    const kept = parsed.data.messages.filter((m) => { const t = addedAt.get(m.externalChatId); return t === undefined || Date.parse(m.sentAt) >= t; }); // chats not tied to an apartment keep the approval flow below
    tooOld = parsed.data.messages.length - kept.length;
    parsed.data.messages = kept;
  }

  const provider = new PushProvider(parsed.data, conn.provider === "make" ? "make" : "mac_whatsapp", conn.provider === "make" ? "email" : "whatsapp");
  try {
    const autoApproved = await autoApproveChats(conn.userId, conn.id, parsed.data.chats);
    // Make sends one message per call; make sure its chat is known even when `chats` is omitted.
    if (parsed.data.chats.length === 0 && parsed.data.messages.length) {
      const seen = new Map(parsed.data.messages.map((m) => [m.externalChatId, { externalChatId: m.externalChatId, title: m.chatTitle, counterpartPhone: m.counterpartPhone ?? null, counterpartEmail: m.counterpartEmail ?? null }]));
      await autoApproveChats(conn.userId, conn.id, [...seen.values()]);
    }
    const s = await runIngestion({ userId: conn.userId, connectionId: conn.id, trigger: "push", provider, ignoreCursor: true });
    // remember discovered chats + agent identity for the Settings page
    await prisma.connection.update({ where: { id: conn.id }, data: { health: JSON.stringify({ ok: true, state: "connected", note: `${parsed.data.agent}${parsed.data.host ? ` @ ${parsed.data.host}` : ""}`, chats: parsed.data.chats.length ? parsed.data.chats : [...new Map(parsed.data.messages.map((m) => [m.externalChatId, { externalChatId: m.externalChatId, title: m.chatTitle, counterpartEmail: m.counterpartEmail ?? null, counterpartPhone: m.counterpartPhone ?? null }])).values()], lastReportAt: new Date().toISOString() }) } });
    // The Mac agent reports every minute; use it as the clock for reading the discovery sheet (throttled inside).
    if (conn.provider === "mac_whatsapp") await syncSheet(conn.userId);
    return NextResponse.json({ ok: true, runId: s.runId, inputCount: s.inputCount, outputCount: s.outputCount, skippedCount: s.skippedCount, failures: s.failures, notAllowlisted: provider.notAllowlisted, autoApproved, droppedBeforeAdded: tooOld });
  } catch (e) {
    await prisma.connection.update({ where: { id: conn.id }, data: { lastError: (e as Error).message } });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
