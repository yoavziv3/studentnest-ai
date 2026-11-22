# Deployment — Cloudflare Workers + D1

Live: https://studentnest-ai.yoavziv3.workers.dev (demo user `demo@studentnest.local` / `demo1234`).
Source: https://github.com/yoavziv3/studentnest-ai (private).

The app runs on Cloudflare Workers through `@opennextjs/cloudflare`; the database is Cloudflare D1
(SQLite) through `@prisma/adapter-d1`. Locally (`npm run dev`, tests, scripts) the same code uses a
SQLite file — `lib/db/index.ts` picks the D1 binding when it runs inside the Workers runtime.

## One-time setup (already done for this account)
```bash
npx wrangler login
npx wrangler d1 create studentnest-ai          # id goes into wrangler.jsonc → d1_databases[0].database_id
npm run cf:migrate                             # applies migrations/*.sql to the remote D1
npm run db:seed && npm run cf:seed-sql         # local seed → migrations/seed.sql (ISO dates)
npm run cf:seed                                # loads the seed into D1 (INSERT OR IGNORE)
openssl rand -hex 32 | npx wrangler secret put SECRETS_KEY
```
Optional secrets: `npx wrangler secret put ANTHROPIC_API_KEY` (switches AI to live mode),
`CIRCLES_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Non-secret vars live in `wrangler.jsonc`.

## Deploy
```bash
npm run cf:deploy        # opennextjs-cloudflare build && deploy
```
Schema changes: `npx prisma migrate dev --name <x>` locally, copy the new
`prisma/migrations/<ts>_<x>/migration.sql` to `migrations/NNNN_<x>.sql`, then `npm run cf:migrate`.

## Workers-specific notes
- No filesystem: fixtures are bundled through `fixtures/index.ts` (register new fixture files there).
- Password hashing (PBKDF2) and secret encryption (AES-GCM) use Web Crypto so they run in both runtimes.
- The D1 adapter infers column types from values, so string columns must never contain bare ISO
  timestamps; the sync cursor is stored as `cursor:<iso>` and seed dates are written as ISO strings.
- `wrangler tail studentnest-ai` streams production logs.
