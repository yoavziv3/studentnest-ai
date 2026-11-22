import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Prisma client factory.
 * - Cloudflare Workers: D1 binding `DB` via @prisma/adapter-d1 (one client per request env).
 * - Node (dev, tests, scripts): local SQLite via DATABASE_URL.
 */
type D1Like = ConstructorParameters<typeof PrismaD1>[0];
const d1Clients = new WeakMap<object, PrismaClient>();
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function resolveClient(): PrismaClient {
  try {
    const { env } = getCloudflareContext() as { env: { DB?: D1Like } };
    if (env?.DB) {
      let c = d1Clients.get(env.DB as object);
      if (!c) {
        c = new PrismaClient({ adapter: new PrismaD1(env.DB) });
        d1Clients.set(env.DB as object, c);
      }
      return c;
    }
  } catch {
    // not running inside the Cloudflare runtime
  }
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient({ log: process.env.PRISMA_LOG ? ["query", "warn", "error"] : ["warn", "error"] });
  }
  return globalForPrisma.prisma;
}

/** Lazy proxy so call sites can keep using `prisma.model.method()` everywhere. */
export const prisma = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const c = resolveClient() as unknown as Record<string | symbol, unknown>;
    const v = c[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(c) : v;
  },
});

/** Parse a JSON text column safely. */
export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
