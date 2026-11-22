import { MESSAGE_FIXTURES } from "@/fixtures";
import type { FetchNewOptions, FetchNewResult, IMessageProvider, ProviderChat, ProviderHealth, ProviderKind, ProviderId } from "./types";

/** Fixture file shape for mock providers (fixtures/whatsapp/*.json, fixtures/gmail/*.json). */
export interface MockFixture {
  provider: "whatsapp" | "email";
  description: string;
  chats: {
    externalChatId: string;
    title: string;
    counterpartPhone?: string | null;
    counterpartEmail?: string | null;
    messages: {
      externalId: string;
      direction: "inbound" | "outbound";
      senderLabel: string;
      body: string;
      sentAt: string;
      subject?: string | null;
    }[];
  }[];
}

export function loadFixture(file: string): MockFixture {
  const key = file.replace(/^.*?(fixtures\/)/, "$1");
  const fx = MESSAGE_FIXTURES[key];
  if (!fx) throw new Error(`unknown fixture ${file} (register it in fixtures/index.ts)`);
  return fx as MockFixture;
}

export function listFixtureFiles(kind: ProviderKind): string[] {
  const dir = kind === "whatsapp" ? "fixtures/whatsapp/" : "fixtures/gmail/";
  return Object.keys(MESSAGE_FIXTURES).filter((k) => k.startsWith(dir)).sort();
}

/**
 * MockProvider replays one or more fixture files. It is the "defined external input" of the
 * repeatable process: drop a new JSON file in fixtures/ and run the ingestion.
 */
export class MockProvider implements IMessageProvider {
  readonly mode = "mock" as const;
  constructor(
    readonly id: ProviderId,
    readonly kind: ProviderKind,
    private files: string[],
  ) {}

  private fixtures(): MockFixture[] {
    return this.files.map(loadFixture);
  }

  async checkHealth(): Promise<ProviderHealth> {
    return { ok: true, state: "demo", note: `MOCK — ${this.files.length} קובצי דוגמה` };
  }

  async listChats(): Promise<{ chats: ProviderChat[]; health: ProviderHealth }> {
    const chats: ProviderChat[] = [];
    for (const fx of this.fixtures()) {
      for (const c of fx.chats) {
        if (!chats.some((x) => x.externalChatId === c.externalChatId)) {
          chats.push({ externalChatId: c.externalChatId, title: c.title, counterpartPhone: c.counterpartPhone, counterpartEmail: c.counterpartEmail, access: "read only" });
        }
      }
    }
    return { chats, health: await this.checkHealth() };
  }

  async fetchNew(opts: FetchNewOptions): Promise<FetchNewResult> {
    const sinceMs = opts.since ? Date.parse(opts.since) : 0;
    const out: FetchNewResult["messages"] = [];
    let maxMs = sinceMs;
    for (const fx of this.fixtures()) {
      for (const c of fx.chats) {
        if (!opts.allowedChatIds.includes(c.externalChatId)) continue;
        for (const m of c.messages) {
          const ms = Date.parse(m.sentAt);
          if (ms <= sinceMs) continue;
          maxMs = Math.max(maxMs, ms);
          out.push({ ...m, externalChatId: c.externalChatId, chatTitle: c.title, counterpartPhone: c.counterpartPhone, counterpartEmail: c.counterpartEmail });
        }
      }
    }
    out.sort((a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt));
    return { messages: out, nextCursor: maxMs ? new Date(maxMs).toISOString() : opts.since, health: await this.checkHealth() };
  }
}

export const MockWhatsAppProvider = (files = listFixtureFiles("whatsapp")) => new MockProvider("mock_whatsapp", "whatsapp", files);
export const MockGmailProvider = (files = listFixtureFiles("email")) => new MockProvider("mock_gmail", "email", files);
