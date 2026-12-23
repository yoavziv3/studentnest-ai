# Limitations, failure cases, cost

## Known limitations
- Live Gmail OAuth routes are not wired (adapter + instructions exist; demo Gmail works). Circles adapter is
  implemented against the published OpenAPI spec but was **not exercised against a real account** in this build.
- No background scheduler: syncs are manual or triggered by an external cron via `POST /api/ingest`.
- Media-only WhatsApp messages are ignored; only text bodies are analyzed.
- Relative dates are resolved by the model; ambiguous ones are flagged for review rather than parsed by code.
- Single-contact assumption per candidate for display (multiple contacts are supported for linking).
- SQLite is single-writer; fine for a demo/course, not for many concurrent users.
- No outbound messaging: every message to a landlord is sent by the student.
- Contract analysis: one PDF per run, up to 10 MB and 40 pages. A scanned PDF has no text the code can read, so its quotes are shown as "not compared" instead of verified. The PDF itself is not stored. The report is not legal advice. See `docs/CONTRACTS.md`.

## Failure cases handled
| Case | Behaviour |
|---|---|
| Duplicate message (same provider + external id) | skipped, counted in `skippedCount`, no side effects |
| Unknown / ambiguous sender | conversation stored as unlinked + review notification; no candidate touched |
| Model output fails schema | `AnalysisRun.validated=false` with errors, failure in run log, notification |
| No API key | MOCK mode with recorded fixtures; unknown message → explicit "no recording" result needing review |
| Provider 401/403/429/offline | connection state `permission_denied / subscription_ended / rate_limited / offline` with the note; run ends cleanly |
| Landlord proposes a time | `VIEWING_PROPOSED`, time stored as *unconfirmed*; confirmation is a separate, approval-gated step |
| Rent in message ≠ stored rent | field proposal, never overwritten automatically |

## Operating cost estimate (100 runs)
Assumptions: one run ≈ 3 inbound messages; prompt ≈ 900 input tokens (cached system prompt ~500) + ≈ 350 output tokens per message.

| Model | Input $/MTok | Output $/MTok | ≈ cost / message | ≈ 100 runs (300 msgs) |
|---|---|---|---|---|
| claude-opus-5-5 | 4.00 | 20.00 | $0.011 | ≈ $3.3 |
| claude-sonnet-5-5 | 2.00 | 10.00 | $0.005 | ≈ $1.6 |
| claude-haiku-5-5 (default) | 0.10 | 0.50 | $0.0003 | **≈ $0.08** |

Infra: SQLite/Next.js on a small VM ≈ $0–5/month; Circles Plus $14.90/month per user if more than 2 chats
are needed; Gmail API free within quota. MOCK mode costs nothing.
