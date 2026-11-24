import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { PushPayloadSchema, PushProvider } from "@/lib/integrations/push";
import { autoApproveChats, connectionForAgentKey } from "@/lib/ingestion/agent-auth";
import { runIngestion } from "@/lib/ingestion/pipeline";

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
    return NextResponse.json({ ok: true, runId: s.runId, inputCount: s.inputCount, outputCount: s.outputCount, skippedCount: s.skippedCount, failures: s.failures, notAllowlisted: provider.notAllowlisted, autoApproved });
  } catch (e) {
    await prisma.connection.update({ where: { id: conn.id }, data: { lastError: (e as Error).message } });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
