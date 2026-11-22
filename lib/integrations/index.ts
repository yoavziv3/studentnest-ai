import { prisma } from "@/lib/db";
import { decryptSecret } from "./secrets";
import { CirclesWhatsAppProvider } from "./circles";
import { GmailProvider } from "./gmail";
import { MockGmailProvider, MockWhatsAppProvider } from "./mock";
import type { IMessageProvider, ProviderId } from "./types";

export * from "./types";

/** Build a provider for a stored connection. Returns null when the connection is not usable. */
export async function providerForConnection(connectionId: string): Promise<{ provider: IMessageProvider | null; reason?: string }> {
  const c = await prisma.connection.findUnique({ where: { id: connectionId } });
  if (!c) return { provider: null, reason: "connection not found" };
  switch (c.provider as ProviderId) {
    case "mock_whatsapp":
      return { provider: MockWhatsAppProvider() };
    case "mock_gmail":
      return { provider: MockGmailProvider() };
    case "circles": {
      const key = c.secretRef ? await decryptSecret(c.secretRef) : process.env.CIRCLES_API_KEY;
      if (!key) return { provider: null, reason: "needs_setup: no Circles API key" };
      return { provider: new CirclesWhatsAppProvider(key) };
    }
    case "gmail": {
      if (!GmailProvider.isConfigured()) return { provider: null, reason: "needs_setup: GOOGLE_CLIENT_ID/SECRET missing" };
      if (!c.secretRef) return { provider: null, reason: "needs_setup: user has not completed OAuth" };
      return { provider: new GmailProvider({ refreshToken: await decryptSecret(c.secretRef) }) };
    }
    case "mac_whatsapp":
      return { provider: null, reason: "push-only: the Mac agent delivers messages to /api/ingest/webhook" };
    default:
      return { provider: null, reason: "unsupported provider" };
  }
}
