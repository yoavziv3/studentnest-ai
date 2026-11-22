import type { FetchNewOptions, FetchNewResult, IMessageProvider, ProviderChat, ProviderHealth, ProviderMessage } from "./types";

/**
 * CirclesWhatsAppProvider — direct, user-authorized, READ-ONLY adapter for the Circles HTTP API.
 *
 * Verified against https://app.usecircles.app/api/openapi.json (spec 2.4.0, 2026-11-19):
 *   GET /api/v1/agent/allowed_chats   -> data.chats[] {chat, chat_ref, name, access, kind, account, archived}
 *   GET /api/v1/agent/activity?since  -> which chats moved (counts only)
 *   GET /api/v1/agent/catch_up?since&chat_ref -> messages {id, at_iso, body, from, fromMe, from_phone, chat_ref, chat}
 * Auth: `Authorization: Bearer circ_...` (minted on the Circles Agents page) or an OAuth 2.1 token.
 * Rate limiting: 429 with Retry-After. 403 subscription_ended when the plan is paused.
 * No webhooks are documented -> this adapter POLLS (activity -> catch_up). Nothing here can send.
 */
export class CirclesWhatsAppProvider implements IMessageProvider {
  readonly id = "circles" as const;
  readonly kind = "whatsapp" as const;
  readonly mode = "live" as const;

  constructor(
    private apiKey: string,
    private baseUrl = process.env.CIRCLES_BASE_URL || "https://app.usecircles.app",
  ) {}

  private async get<T>(pathname: string, params: Record<string, string | number | undefined>): Promise<{ data: T | null; health: ProviderHealth }> {
    const url = new URL(pathname, this.baseUrl);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    let res: Response;
    try {
      res = await fetch(url, { headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json" }, cache: "no-store" });
    } catch (e) {
      return { data: null, health: { ok: false, state: "offline", note: `network error: ${(e as Error).message}` } };
    }
    if (res.status === 401) return { data: null, health: { ok: false, state: "permission_denied", httpStatus: 401, note: "המפתח נדחה (401). יש להנפיק מפתח חדש בעמוד Agents של Circles." } };
    if (res.status === 403) {
      const body = await res.text();
      const ended = body.includes("subscription_ended");
      return { data: null, health: { ok: false, state: ended ? "subscription_ended" : "permission_denied", httpStatus: 403, note: ended ? "המנוי ב-Circles הסתיים" : "אין הרשאה (403)" } };
    }
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after") || "60");
      return { data: null, health: { ok: false, state: "rate_limited", httpStatus: 429, retryAfterSec: ra, note: `מגבלת קצב — לנסות שוב בעוד ${ra} שנ׳` } };
    }
    if (!res.ok) return { data: null, health: { ok: false, state: "offline", httpStatus: res.status, note: `HTTP ${res.status}` } };
    const json = (await res.json()) as { data: T };
    return { data: json.data, health: { ok: true, state: "connected", httpStatus: res.status } };
  }

  async checkHealth(): Promise<ProviderHealth> {
    const r = await this.get<unknown>("/api/v1/agent/allowed_chats", { page_size: 1 });
    return r.health;
  }

  async listChats(): Promise<{ chats: ProviderChat[]; health: ProviderHealth }> {
    type ChatsResp = { chats: { chat: string; chat_ref: string; name?: string; access: "read only" | "read and send"; kind?: string; archived?: boolean }[]; pagination?: { has_more: boolean; next_url?: string } };
    const chats: ProviderChat[] = [];
    const r = await this.get<ChatsResp>("/api/v1/agent/allowed_chats", { page_size: 100 });
    if (!r.data) return { chats, health: r.health };
    let page = r.data;
    for (let i = 0; i < 20; i++) {
      for (const c of page.chats) chats.push({ externalChatId: c.chat_ref, title: c.name || c.chat, access: c.access });
      if (!page.pagination?.has_more || !page.pagination.next_url) break;
      // Docs: "Navigate pagination.next_url unchanged."
      const next = await fetch(page.pagination.next_url, { headers: { Authorization: `Bearer ${this.apiKey}` } });
      if (!next.ok) break;
      page = ((await next.json()) as { data: ChatsResp }).data;
    }
    return { chats, health: r.health };
  }

  async fetchNew(opts: FetchNewOptions): Promise<FetchNewResult> {
    const since = opts.since ?? new Date(Date.now() - 7 * 86400_000).toISOString();
    type Act = { chats: { chat_ref: string; messages: number; last_at_iso: string }[] };
    const act = await this.get<Act>("/api/v1/agent/activity", { since, page_size: 100 });
    if (!act.data) return { messages: [], nextCursor: opts.since, health: act.health };

    const moved = act.data.chats.filter((c) => opts.allowedChatIds.includes(c.chat_ref));
    const messages: ProviderMessage[] = [];
    let maxIso = since;
    type Catch = { messages?: CirclesMsg[]; chats?: { chat_ref: string; chat: string; messages: CirclesMsg[] }[] };
    type CirclesMsg = { id: string; at_iso: string; body?: string; from?: string; fromMe?: boolean; from_phone?: string; chat_ref: string; chat?: string; type?: string };
    for (const c of moved) {
      const r = await this.get<Catch>("/api/v1/agent/catch_up", { since, chat_ref: c.chat_ref, page_size: 200 });
      if (!r.data) return { messages, nextCursor: opts.since, health: r.health };
      const list: CirclesMsg[] = r.data.messages ?? r.data.chats?.flatMap((x) => x.messages) ?? [];
      for (const m of list) {
        if (!m.body) continue; // media-only messages are not analyzed in V1
        if (Date.parse(m.at_iso) > Date.parse(maxIso)) maxIso = m.at_iso;
        messages.push({
          externalChatId: m.chat_ref,
          chatTitle: m.chat ?? c.chat_ref,
          counterpartPhone: m.fromMe ? null : m.from_phone ?? null,
          externalId: m.id,
          direction: m.fromMe ? "outbound" : "inbound",
          senderLabel: m.fromMe ? "אני" : m.from ?? m.from_phone ?? "לא ידוע",
          body: m.body,
          sentAt: m.at_iso,
        });
      }
    }
    messages.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
    return { messages, nextCursor: maxIso, health: act.health };
  }
}
