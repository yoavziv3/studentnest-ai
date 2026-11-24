/** Shared provider contract. All adapters are READ-ONLY in V1 (no send capability is exposed). */
export type ProviderId = "mock_whatsapp" | "mock_gmail" | "circles" | "gmail" | "instinct" | "mac_whatsapp" | "make";
export type ProviderKind = "whatsapp" | "email";
export type ProviderMode = "live" | "mock" | "disabled";

export type ConnectionState =
  | "connected"
  | "demo"
  | "needs_setup"
  | "permission_denied"
  | "offline"
  | "rate_limited"
  | "subscription_ended"
  | "unsupported"
  | "disconnected";

export interface ProviderChat {
  externalChatId: string;
  title: string;
  counterpartPhone?: string | null;
  counterpartEmail?: string | null;
  access?: "read only" | "read and send" | "unknown";
}

export interface ProviderMessage {
  externalChatId: string;
  chatTitle: string;
  counterpartPhone?: string | null;
  counterpartEmail?: string | null;
  externalId: string;
  direction: "inbound" | "outbound";
  senderLabel: string;
  body: string;
  /** ISO 8601 with offset */
  sentAt: string;
  subject?: string | null;
  /** Optional pre-computed AI extraction (e.g. produced by a Make scenario). Validated by the pipeline. */
  extraction?: unknown;
  extractedBy?: string | null;
}

export interface ProviderHealth {
  ok: boolean;
  state: ConnectionState;
  note?: string;
  httpStatus?: number;
  retryAfterSec?: number;
}

export interface FetchNewOptions {
  /** Opaque cursor from the previous sync (ISO timestamp for polling adapters). */
  since: string | null;
  /** Only chats the user explicitly allowlisted may be read. */
  allowedChatIds: string[];
}

export interface FetchNewResult {
  messages: ProviderMessage[];
  nextCursor: string | null;
  health: ProviderHealth;
}

export interface IMessageProvider {
  readonly id: ProviderId;
  readonly kind: ProviderKind;
  readonly mode: ProviderMode;
  /** Chats this connection can see (for the allowlist UI). */
  listChats(): Promise<{ chats: ProviderChat[]; health: ProviderHealth }>;
  /** New messages since cursor, limited to allowlisted chats. */
  fetchNew(opts: FetchNewOptions): Promise<FetchNewResult>;
  /** Lightweight connectivity check. */
  checkHealth(): Promise<ProviderHealth>;
}
