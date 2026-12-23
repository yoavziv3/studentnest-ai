# StudentNest AI — CRM לחיפוש דירה לסטודנטים (באר שבע)

Hebrew-first, RTL web app that helps a student track apartment candidates, landlord conversations,
AI-suggested status changes and tasks. Built for the Information Systems Foundations course.

**What works now (Process 2 — AI conversation CRM):** candidate pipeline (Kanban / list / detail),
message ingestion from WhatsApp (Mac agent reading the official desktop app, Circles API, or demo fixtures) and Gmail (OAuth adapter or demo fixtures),
schema-validated AI extraction (live Claude or recorded MOCK), deterministic business rules, human-approval
proposals, tasks, notifications, full audit timeline, per-chat consent, ingestion run logs, run-evidence harness.

**Contract analysis (Process 4):** upload one lease contract as a PDF and get a structured Hebrew report
over 15 fixed topics (clause, page, exact quote, plain explanation, attention level, question for the
landlord), a DOCX download, and a hand-off of the approved questions to the apartment card. The model
proposes; code verifies quotes against the file and sets the attention levels. See `docs/CONTRACTS.md`.

## Quick start

```bash
cp .env.example .env        # defaults work out of the box (SQLite + MOCK AI)
npm install
npm run setup               # prisma generate + migrate + seed demo data
npm run dev                 # http://localhost:3000
```

Sign in with the demo student: `demo@studentnest.local` / `demo1234`.

Then: **הגדרות וחיבורים → וואטסאפ — דמו → הרצת סנכרון דמו** (and the same for Gmail demo). Go to
**הדירות שלי** to see auto-applied changes, pending AI proposals with evidence, tasks and the audit log.

## The repeatable process (course deliverable)

| Step | Where |
|---|---|
| Defined external input | `fixtures/whatsapp/*.json`, `fixtures/gmail/*.json` (drop a new file = new input) or a live provider |
| Saved definition | code in `lib/ingestion`, `lib/ai` (prompt `crm-extract-v1.2`), `lib/integrations`, `prisma/migrations` |
| Fixed output | Zod-validated JSON (`lib/ai/schema.ts`) + rows in `Message`, `AnalysisRun`, `Proposal`, `Task`, `AuditEvent`, `IngestionRun` |
| Documented runs | `npm run demo:run` → `docs/run-evidence/*.md|json` (4 inputs + idempotent re-run) |
| Transferability | this README, `docs/TESTING.md`, `docs/ARCHITECTURE.md` |

```bash
npm run demo:run                                   # all fixtures, writes docs/run-evidence/
npm run demo:run -- fixtures/whatsapp/run-2-unavailable.json
npm test                                           # vitest: rules + end-to-end pipeline on a fresh test DB
```

Set `ANTHROPIC_API_KEY` in `.env` to switch the pipeline from **MOCK** (recorded fixtures) to a **live**
model call (`ANTHROPIC_MODEL`, default `claude-haiku-5-5`; set it to `claude-sonnet-5-5` or `claude-opus-5-5` for a stronger model). The UI shows which mode is active.

## Live deployment

Cloudflare Workers + D1: **https://studentnest-ai.yoavziv3.workers.dev** — see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
Deploy with `npm run cf:deploy`.

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — modules, data model, AI vs deterministic split, diagram
- [docs/API.md](docs/API.md) — HTTP endpoints and the integration contracts for the other modules
- [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) — Circles (WhatsApp) findings, Instinct feasibility, Gmail setup
- [docs/MAKE.md](docs/MAKE.md) — Make scenario: landlord e-mails with an AI step, into the CRM
- [docs/MAC_AGENT.md](docs/MAC_AGENT.md) — live WhatsApp ingestion from the official Mac app (no linked device)
- [docs/SECURITY.md](docs/SECURITY.md) — consent, secrets, privacy, risks
- [docs/TESTING.md](docs/TESTING.md) — tests, demo runs, manual QA checklist
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Cloudflare Workers + D1 setup and deploy commands
- [docs/LIMITATIONS.md](docs/LIMITATIONS.md) — limitations, failure cases, operating cost for 100 runs
- [docs/CLAUDE_CODE_MASTER_PROMPT.md](docs/CLAUDE_CODE_MASTER_PROMPT.md) — the original build brief

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js app |
| `npm run setup` | generate client, apply migrations, seed demo data |
| `npm run db:seed` | (re)seed — idempotent |
| `npm run demo:run [file]` | ingestion demo → `docs/run-evidence/` |
| `npm test` | Vitest suite (fresh `prisma/test.db`) |
| `npm run typecheck` / `npm run lint` | TypeScript / ESLint |

## Stack

Next.js 16 (App Router, server actions) · TypeScript · Tailwind v4 · lucide-react · dnd-kit ·
Prisma 6 + SQLite (migration path to Supabase/Postgres in `docs/ARCHITECTURE.md`) · Zod ·
`@anthropic-ai/sdk` (structured outputs) · Vitest.
