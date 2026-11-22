/**
 * Secrets at rest: AES-256-GCM via Web Crypto (Node + Cloudflare Workers), key derived from SECRETS_KEY.
 * Server-side only. Never import from client components.
 */
async function key(): Promise<CryptoKey> {
  const k = process.env.SECRETS_KEY;
  if (!k || k.length < 16) throw new Error("SECRETS_KEY is missing or too short (see .env.example)");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function encryptSecret(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(plain)));
  return `v2.${b64(iv)}.${b64(enc)}`;
}

export async function decryptSecret(blob: string): Promise<string> {
  const [v, ivB, encB] = blob.split(".");
  if (v !== "v2") throw new Error("Unknown secret format");
  const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(ivB) }, await key(), unb64(encB));
  return new TextDecoder().decode(dec);
}

export function maskSecret(s: string): string {
  if (s.length <= 8) return "••••";
  return `${s.slice(0, 5)}…${s.slice(-3)}`;
}
