# Architecture

## Layout

```
app/
  login/                     sign-in / sign-up (cookie sessions, scrypt hashes)
  (dashboard)/               authenticated shell (top nav, RTL)
    page.tsx                 סקירה כללית — live CRM counts, tasks, notifications, activity
    apartments/              הדירות שלי — Kanban (dnd-kit) / list / detail (timeline, proposals, tasks, notes)
    settings/                הגדרות וחיבורים — connections, per-chat allowlist, review queue, run log
    discover|assistant             apartment search and the personal assistant
    contracts/                 ניתוח חוזים — upload, list of analyses, one report page (docs/CONTRACTS.md)
  api/                       JSON endpoints (see docs/API.md)
components/ui, layout, crm   design system + CRM widgets
lib/
  db/        Prisma client
  auth/      sessions
  crm/       status enum + Hebrew labels + transition rules, service (status change, tasks, proposals, audit), phone/email normalization
  ai/        Zod extraction schema, versioned prompt, analyzer (live Claude via messages.parse, or MOCK recorded fixtures)
  integrations/  IMessageProvider, MockProvider, CirclesWhatsAppProvider, GmailProvider, InstinctBridge (unsupported), secrets (AES-GCM)
  contracts/ process 4: PDF text, prompt + schema, quote verification, level rules, DOCX, follow-up message
  ingestion/ pipeline: fetch → dedupe → link → store → analyze → validate → rules → tasks/proposals → audit → run log
  actions.ts server actions used by the UI
fixtures/   whatsapp/, gmail/ (inputs) · ai/ (recorded MOCK outputs keyed by message id)
prisma/     schema + migrations + seed
scripts/    run-demo.ts (evidence harness)
tests/      vitest
docs/       this folder, run-evidence/
```

## Data model (Prisma, SQLite)

- `User`, `Session`
- `Apartment` — global record (address, rent, rooms, sqm, source, url…)
- `Candidate` — **per-user** pipeline entry (`userId + apartmentId` unique): status, notes, viewingAt, viewingConfirmed
- `LandlordContact` — name, phone (E.164), email; used for deterministic conversation linking
- `Connection` — provider (`mock_whatsapp|mock_gmail|circles|gmail`), state, encrypted `secretRef`, `lastSyncCursor`, health
- `ChatAllowlist` — explicit per-chat consent (+ optional explicit candidate mapping)
- `Conversation` (unique `provider+externalChatId`) → `Message` (unique `provider+externalId` = idempotency key)
- `AnalysisRun` — one per analyzed message: mode (live/mock), model & prompt version, raw + validated output, latency, tokens
- `Proposal` — AI-suggested change (status/field) with state `pending|approved|rejected|auto_applied` and evidence message
- `Task` (unique `candidateId+dedupeKey` → no duplicate AI tasks), `AuditEvent`, `Notification`, `IngestionRun`

Timestamps are stored in UTC and rendered in `Asia/Jerusalem` (`lib/utils.ts`).

## Pipeline

```mermaid
flowchart LR
  T[Trigger: manual / demo script / scheduler] --> P[Provider.fetchNew(since, allowlist)]
  P -->|only allowlisted chats| D{duplicate? provider+externalId}
  D -->|yes| S[skip, count]
  D -->|no| L[Link conversation → candidate<br/>explicit map ▸ unique phone/email ▸ else UNLINKED+review]
  L --> M[(Message row + audit)]
  M -->|inbound only| A[AI analyze<br/>live Claude structured output<br/>or MOCK recorded fixture]
  A --> V{Zod validation}
  V -->|fail| F[AnalysisRun.validated=false + notification]
  V -->|ok| R[Deterministic rules]
  R -->|confidence ≥0.75, not high-impact, forward move, no review flag| AUTO[auto-apply status / proposed viewing time<br/>+ audit + auto_applied proposal]
  R -->|otherwise| PR[Pending Proposal + notification]
  R --> TK[Tasks (idempotent per message)]
  AUTO & PR & TK --> RUN[(IngestionRun log, cursor, connection health)]
```

### AI vs deterministic code

| Done by the model (`lib/ai`) | Done by code (`lib/ingestion`, `lib/crm`) |
|---|---|
| Hebrew summary, intent classification, fact extraction with verbatim evidence quotes, suggested status, suggested next actions, confidence, needs-review flag | identifier linking (phone E.164 / email / explicit mapping), idempotency, schema validation, date parsing checks, high-impact gate (`VIEWING_CONFIRMED`, `CONTRACT_RECEIVED`, `SIGNED`, `REJECTED`, `UNAVAILABLE` never auto-apply), forward-only auto transitions, conflict detection (rent / existing viewing), task persistence, notifications, audit, cursors |

The model never writes to the database; it returns JSON that must pass `ExtractionSchema`. Identifiers
(`candidate_id`, `message_external_id`) are attached by code, never trusted from the model.

## Integration boundaries for the other processes

- Listing extraction → `POST /api/integrations/listings/upsert` (docs/API.md)
- Contract analysis → `GET /api/hooks/contract-received` (candidates in stage `CONTRACT_RECEIVED` + evidence); `POST` reserved (501)
- Personal assistant → will consume `Conversation`/`Message` rows; **no send capability exists** in this codebase by design
- Matching/recommendations → `Apartment` is global; per-user data stays in `Candidate`

## Migration path to Supabase / Postgres

1. Change `datasource db { provider = "postgresql" }`, set `DATABASE_URL`, run `prisma migrate dev` (schema uses only portable types; JSON columns are `String`).
2. Replace `lib/auth` with Supabase Auth and keep `userId` scoping; add RLS policies `user_id = auth.uid()` on `Candidate`, `Connection`, `ChatAllowlist`, `Task`, `AuditEvent`, `Notification`, `IngestionRun`.
3. Move `SECRETS_KEY` to a managed secret; keep encryption server-side (or use Supabase Vault).
4. Run ingestion as a scheduled Edge Function / cron hitting `runIngestion` per enabled connection.
