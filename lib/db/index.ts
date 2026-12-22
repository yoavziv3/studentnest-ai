import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Prisma client factory.
 * - Cloudflare Workers: D1 binding `DB` via @prisma/adapter-d1, one client per request.
 *   A client shared between requests breaks under simultaneous requests: Prisma batches
 *   their queries together, and the Workers runtime cancels a request that waits on a
 *   promise created by another one ("code had hung", HTTP 500).
 * - Node (dev, tests, scripts): local SQLite via DATABASE_URL.
 */
type D1Like = ConstructorParameters<typeof PrismaD1>[0];
/** Keyed by the per-request context object that OpenNext creates for each request. */
const d1Clients = new WeakMap<object, PrismaClient>();
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function resolveClient(): PrismaClient {
  try {
    const requestContext = getCloudflareContext() as unknown as { env: { DB?: D1Like } };
    const db = requestContext.env?.DB;
    if (db) {
      let c = d1Clients.get(requestContext);
      if (!c) {
        c = new PrismaClient({ adapter: new PrismaD1(db) });
        d1Clients.set(requestContext, c);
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
