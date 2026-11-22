import crypto from "node:crypto";

/**
 * Secrets at rest: AES-256-GCM with a key derived from SECRETS_KEY.
 * Server-side only. Never import from client components.
 */
function key(): Buffer {
  const k = process.env.SECRETS_KEY;
  if (!k || k.length < 16) throw new Error("SECRETS_KEY is missing or too short (see .env.example)");
  return crypto.createHash("sha256").update(k).digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${enc.toString("base64url")}`;
}

export function decryptSecret(blob: string): string {
  const [v, ivB, tagB, encB] = blob.split(".");
  if (v !== "v1") throw new Error("Unknown secret format");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encB, "base64url")), decipher.final()]).toString("utf8");
}

export function maskSecret(s: string): string {
  if (s.length <= 8) return "••••";
  return `${s.slice(0, 5)}…${s.slice(-3)}`;
}
