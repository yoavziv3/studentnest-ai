import type { FetchNewOptions, FetchNewResult, IMessageProvider, ProviderChat, ProviderHealth, ProviderMessage } from "./types";

/**
 * GmailProvider — official Gmail REST API, READ-ONLY (scope gmail.readonly), polling path for the MVP.
 * Push (users.watch + Pub/Sub) is documented in docs/INTEGRATIONS.md but not required for V1.
 *
 * Requires: GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET and a per-user refresh token stored encrypted.
 * The allowlist contains landlord e-mail addresses; only threads involving those addresses are read.
 */
export interface GmailCredentials {
  refreshToken: string;
}

export class GmailProvider implements IMessageProvider {
  readonly id = "gmail" as const;
  readonly kind = "email" as const;
  readonly mode = "live" as const;
  private accessToken: string | null = null;

  constructor(private creds: GmailCredentials) {}

  static isConfigured(): boolean {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  }

  private async token(): Promise<string> {
    if (this.accessToken) return this.accessToken;
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        refresh_token: this.creds.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    if (!res.ok) throw Object.assign(new Error(`token refresh failed: ${res.status}`), { status: res.status });
    const j = (await res.json()) as { access_token: string };
    this.accessToken = j.access_token;
    return j.access_token;
  }

  private async api<T>(pathname: string, params: Record<string, string> = {}): Promise<T> {
    const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/${pathname}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${await this.token()}` }, cache: "no-store" });
    if (!res.ok) throw Object.assign(new Error(`gmail ${pathname}: ${res.status}`), { status: res.status });
    return (await res.json()) as T;
  }

  private healthFromError(e: unknown): ProviderHealth {
    const status = (e as { status?: number }).status;
    if (status === 401 || status === 403) return { ok: false, state: "permission_denied", httpStatus: status, note: "ההרשאה ל-Gmail בוטלה או פגה. יש להתחבר מחדש." };
    if (status === 429) return { ok: false, state: "rate_limited", httpStatus: 429 };
    return { ok: false, state: "offline", note: (e as Error).message };
  }

  async checkHealth(): Promise<ProviderHealth> {
    try {
      await this.api("profile");
      return { ok: true, state: "connected" };
    } catch (e) {
      return this.healthFromError(e);
    }
  }

  /** For Gmail, "chats" are the landlord addresses the user chooses; we expose recent correspondents. */
  async listChats(): Promise<{ chats: ProviderChat[]; health: ProviderHealth }> {
    try {
      const list = await this.api<{ messages?: { id: string }[] }>("messages", { maxResults: "50", q: "newer_than:30d" });
      const seen = new Map<string, ProviderChat>();
      for (const m of list.messages ?? []) {
        const msg = await this.api<GmailMessage>(`messages/${m.id}`, { format: "metadata", metadataHeaders: "From" });
        const from = header(msg, "From");
        const email = extractEmail(from);
        if (email && !seen.has(email)) seen.set(email, { externalChatId: email, title: from, counterpartEmail: email, access: "read only" });
      }
      return { chats: [...seen.values()], health: { ok: true, state: "connected" } };
    } catch (e) {
      return { chats: [], health: this.healthFromError(e) };
    }
  }

  async fetchNew(opts: FetchNewOptions): Promise<FetchNewResult> {
    if (opts.allowedChatIds.length === 0) return { messages: [], nextCursor: opts.since, health: { ok: true, state: "connected", note: "no allowlisted addresses" } };
    const sinceSec = Math.floor((opts.since ? Date.parse(opts.since) : Date.now() - 7 * 86400_000) / 1000);
    const q = `after:${sinceSec} (${opts.allowedChatIds.map((a) => `from:${a} OR to:${a}`).join(" OR ")})`;
    try {
      const list = await this.api<{ messages?: { id: string; threadId: string }[] }>("messages", { q, maxResults: "100" });
      const messages: ProviderMessage[] = [];
      let maxMs = sinceSec * 1000;
      for (const m of list.messages ?? []) {
        const full = await this.api<GmailMessage>(`messages/${m.id}`, { format: "full" });
        const from = header(full, "From");
        const fromEmail = extractEmail(from);
        const counterpart = opts.allowedChatIds.find((a) => (from + header(full, "To")).toLowerCase().includes(a.toLowerCase()));
        if (!counterpart) continue;
        const inbound = fromEmail === counterpart.toLowerCase();
        const ms = Number(full.internalDate);
        maxMs = Math.max(maxMs, ms);
        messages.push({
          externalChatId: counterpart,
          chatTitle: counterpart,
          counterpartEmail: counterpart,
          externalId: full.id,
          direction: inbound ? "inbound" : "outbound",
          senderLabel: inbound ? from : "אני",
          subject: header(full, "Subject"),
          body: extractBody(full) || full.snippet || "",
          sentAt: new Date(ms).toISOString(),
        });
      }
      messages.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
      return { messages, nextCursor: new Date(maxMs).toISOString(), health: { ok: true, state: "connected" } };
    } catch (e) {
      return { messages: [], nextCursor: opts.since, health: this.healthFromError(e) };
    }
  }
}

interface GmailMessage {
  id: string;
  threadId: string;
  internalDate: string;
  snippet?: string;
  payload?: { headers?: { name: string; value: string }[]; mimeType?: string; body?: { data?: string }; parts?: GmailMessage["payload"][] };
}
function header(m: GmailMessage, name: string): string {
  return m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}
function extractEmail(s: string): string | null {
  const m = s.match(/<([^>]+)>/) ?? s.match(/([^\s<>]+@[^\s<>]+)/);
  return m ? m[1].toLowerCase() : null;
}
function extractBody(m: GmailMessage): string {
  const walk = (p: GmailMessage["payload"] | undefined): string => {
    if (!p) return "";
    if (p.mimeType === "text/plain" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
    for (const part of p.parts ?? []) {
      const t = walk(part);
      if (t) return t;
    }
    return "";
  };
  return walk(m.payload);
}
