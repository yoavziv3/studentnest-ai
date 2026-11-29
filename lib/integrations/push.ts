import { z } from "zod";
import type { FetchNewOptions, FetchNewResult, IMessageProvider, ProviderChat, ProviderHealth } from "./types";

/** Payload posted by push agents (e.g. mac-agent/agent.mjs) to POST /api/ingest/webhook. */
export const PushPayloadSchema = z.object({
  agent: z.string().min(1).max(100),
  host: z.string().max(200).optional(),
  chats: z.array(z.object({ externalChatId: z.string().min(1), title: z.string().min(1), counterpartPhone: z.string().nullable().optional(), counterpartEmail: z.string().nullable().optional() })).max(500).default([]),
  messages: z.array(z.object({
    externalChatId: z.string().min(1),
    chatTitle: z.string().min(1),
    counterpartPhone: z.string().nullable().optional(),
    counterpartEmail: z.string().nullable().optional(),
    externalId: z.string().min(1).max(200),
    direction: z.enum(["inbound", "outbound"]),
    senderLabel: z.string().min(1).max(200),
    body: z.string().min(1).max(20000),
    sentAt: z.string().datetime({ offset: true }),
    subject: z.string().nullable().optional(),
    extraction: z.unknown().optional(),
    extractedBy: z.string().max(200).nullable().optional(),
  })).max(2000),
});
export type PushPayload = z.infer<typeof PushPayloadSchema>;

/**
 * No-code tools (Make) hand over the model's answer as text, sometimes wrapped in a ```json fence.
 * Turn that into an object; anything unparseable is returned unchanged so schema validation rejects it
 * and the site analyzer takes over.
 */
export function coerceExtraction(x: unknown): unknown {
  if (typeof x !== "string") return x;
  const a = x.indexOf("{"), b = x.lastIndexOf("}");
  if (a < 0 || b <= a) return x;
  try { return JSON.parse(x.slice(a, b + 1)); } catch { return x; }
}

/**
 * PushProvider wraps one webhook delivery as an IMessageProvider so the standard ingestion pipeline
 * (allowlist → dedupe → link → analyze → rules → audit) applies unchanged. Live data, pushed by the agent.
 */
export class PushProvider implements IMessageProvider {
  readonly mode = "live" as const;
  notAllowlisted: string[] = [];

  constructor(
    private payload: PushPayload,
    readonly id: "mac_whatsapp" | "make" = "mac_whatsapp",
    readonly kind: "whatsapp" | "email" = "whatsapp",
  ) {}

  async checkHealth(): Promise<ProviderHealth> {
    return { ok: true, state: "connected", note: `${this.payload.agent}${this.payload.host ? ` @ ${this.payload.host}` : ""}` };
  }
  async listChats(): Promise<{ chats: ProviderChat[]; health: ProviderHealth }> {
    return { chats: this.payload.chats.map((c) => ({ ...c, access: "read only" as const })), health: await this.checkHealth() };
  }
  async fetchNew(opts: FetchNewOptions): Promise<FetchNewResult> {
    const allowed = new Set(opts.allowedChatIds);
    const dropped = new Set<string>();
    const messages = this.payload.messages.filter((m) => {
      if (allowed.has(m.externalChatId)) return true;
      dropped.add(m.externalChatId);
      return false;
    });
    this.notAllowlisted = [...dropped];
    messages.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
    const last = messages.at(-1)?.sentAt ?? opts.since;
    return { messages, nextCursor: last ?? null, health: await this.checkHealth() };
  }
}
