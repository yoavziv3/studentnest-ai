# API

All endpoints require the session cookie (sign in first) and are scoped to the signed-in user.
Responses are JSON. Errors: `401 {error:"unauthorized"}`, `400/422 {error, issues?}`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | DB + AI mode (`live`/`mock`) |
| GET | `/api/candidates` | the user's pipeline |
| GET | `/api/candidates/:id` | full candidate incl. messages, analyses, proposals, audit |
| PATCH | `/api/candidates/:id` `{status}` | manual status change (validated enum, logged) |
| POST | `/api/ingest` `{connectionId, trigger?}` | run one ingestion for a connection; returns `IngestionSummary` |
| POST | `/api/integrations/listings/intake` | discovery process delivers one extracted listing as a lead (Bearer key), see [LISTINGS.md](LISTINGS.md) |
| POST | `/api/integrations/listings/upsert` | older session-authenticated contract, kept for the UI; the discovery scenario uses `intake` |
| GET | `/api/hooks/contract-received` | cards in stage `CONTRACT_RECEIVED`, each with its latest finished contract analysis (counts, questions) |
| POST | `/api/contracts/analyze` | process 4: multipart `file` (PDF) + optional `candidateId`; streams NDJSON `stage` / `ping` lines and one final `result` |
| GET | `/api/contracts/{id}/report` | the DOCX report of a finished analysis (`Lease_Analysis_<file>_<date>.docx`), owner only |

Most UI mutations use Next.js server actions in `lib/actions.ts` (same validation and audit path).

## `POST /api/integrations/listings/upsert`

```json
{
  "listing_source": "yad2",
  "listing_url": "https://example.com/listing/123",
  "address": "רחוב רגר 12",
  "neighborhood": "שכונה ד׳",
  "monthly_rent": 3200,
  "room_count": 3,
  "sqm": 78,
  "furnished": true,
  "description": "…",
  "image_url": "https://…",
  "landlord": { "name": "דנה לוי", "phone": "+972505550001", "email": "dana@example.com" },
  "add_to_pipeline": true
}
```
Upserts the global apartment by `(listing_source, listing_url)` (idempotent) and, when `add_to_pipeline`,
creates/keeps the user's `Candidate` in `SAVED`. Response: `{apartment_id, candidate_id|null, created}`.

## Ingestion summary shape

```json
{ "runId": "…", "provider": "mock_whatsapp", "mode": "mock", "inputCount": 2, "outputCount": 2,
  "skippedCount": 0, "failures": [], "latencyMs": 13,
  "health": { "ok": true, "state": "demo" },
  "log": [{ "t": "ISO", "step": "fetch|dedupe|link|store|analyze|auto-apply|propose|task|error", "detail": "…" }] }
```

## AI extraction contract (`lib/ai/schema.ts`)

```json
{
  "candidate_id": "cand-001", "source": "whatsapp", "message_external_id": "wa-msg-1002",
  "summary_he": "…", "detected_intent": "VIEWING_PROPOSAL", "proposed_status": "VIEWING_PROPOSED",
  "facts": [{ "field": "viewing_time", "value": "2026-11-24T17:00:00+02:00", "evidence_quote": "…" }],
  "next_actions": [{ "title_he": "לאשר את מועד הסיור", "due_at": null }],
  "confidence": 0.9, "needs_human_review": false, "review_reason_he": null
}
```
Intents: `VIEWING_PROPOSAL, VIEWING_CONFIRMATION, VIEWING_CANCELLED, AVAILABLE, UNAVAILABLE, PRICE_OR_TERMS, NEGOTIATION, CONTRACT_SENT, QUESTION, GREETING_OR_SMALLTALK, OTHER`.
Statuses: `SAVED, CONTACTED, WAITING_RESPONSE, VIEWING_PROPOSED, VIEWING_CONFIRMED, NEGOTIATING, CONTRACT_RECEIVED, SIGNED, REJECTED, UNAVAILABLE`.

## Scheduling

No background worker is bundled. Options: a cron/n8n job calling `POST /api/ingest` with a session cookie,
or a server-side job that imports `runIngestion` (see `scripts/run-demo.ts`). Circles and Gmail (polling)
both need a cadence of a few minutes; respect `Retry-After` on 429 (the adapters surface it as `rate_limited`).
