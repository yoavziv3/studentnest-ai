import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** Each test file gets a fresh SQLite database (prisma/test.db) seeded with demo data. */
export function freshTestDb() {
  const db = path.join(process.cwd(), "prisma", "test.db");
  for (const f of [db, `${db}-journal`]) if (fs.existsSync(f)) fs.unlinkSync(f);
  process.env.DATABASE_URL = "file:./test.db";
  process.env.SECRETS_KEY = "test-secrets-key-0123456789abcdef";
  process.env.GEOCODING = "off"; // tests never call the external geocoder
  delete process.env.ANTHROPIC_API_KEY; // tests always run in MOCK mode (deterministic)
  const env = { ...process.env, DATABASE_URL: "file:./test.db" };
  execSync("npx prisma migrate deploy", { env, stdio: "ignore" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "ignore" });
}
