import { getCloudflareContext } from "@opennextjs/cloudflare";

/** The two rate limiters declared in wrangler.jsonc. */
type LimiterName = "LOGIN_LIMITER" | "AI_LIMITER";
interface Limiter { limit(o: { key: string }): Promise<{ success: boolean }> }

/**
 * True when the call may go on. The counters live in Cloudflare (Workers Rate Limiting binding),
 * so they hold across isolates. Without the binding (local dev, tests) nothing is limited.
 */
export async function withinLimit(name: LimiterName, key: string): Promise<boolean> {
  try {
    const { env } = getCloudflareContext() as unknown as { env: Partial<Record<LimiterName, Limiter>> };
    const limiter = env?.[name];
    return limiter ? (await limiter.limit({ key })).success : true;
  } catch {
    return true;
  }
}

/** Minimum length for a password that is being set now (existing passwords are not re-checked). */
export const PASSWORD_MIN = 8;

/**
 * Who may open a new account.
 * - REGISTRATION_CODE set: only with that invitation code.
 * - Not set, in production: nobody (the site holds real conversations and a paid model key).
 * - Not set, in development: anyone.
 */
export function registrationMode(): "code" | "closed" | "open" {
  if (process.env.REGISTRATION_CODE) return "code";
  return process.env.NODE_ENV === "production" ? "closed" : "open";
}

export function registrationCodeMatches(given: string): boolean {
  const expected = process.env.REGISTRATION_CODE ?? "";
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
