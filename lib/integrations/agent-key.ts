/** Agent API keys: shown once, stored as a SHA-256 hash in Connection.secretRef ("hash:<hex>"). */
export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function newAgentKey(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return `sna_${[...b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}
export async function keyRef(key: string): Promise<string> {
  return `hash:${await sha256Hex(key)}`;
}
