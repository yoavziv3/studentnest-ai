# Make scenario: landlord e-mails into the CRM

This is the **workflow-automation process** (course category 1). A Make scenario watches Gmail, runs an
**AI step** that extracts structured facts from the e-mail, and posts the result to the site. The site validates the
extraction with the same Zod schema as every other source and applies the deterministic business rules
(dedupe, linking to the apartment by e-mail, status rules, tasks, audit log).

```
Gmail: Watch emails ──► AI step (extraction JSON) ──► HTTP: POST /api/ingest/webhook ──► CRM (validate, rules, audit)
```

| Part | Who does it |
|---|---|
| Trigger, mapping, delivery | Make (no code) |
| Understanding the e-mail: intent, facts with quotes, suggested status, confidence | AI step inside Make |
| Validation, de-duplication, linking, status transitions, tasks, notifications, audit | Site code (deterministic) |

If the AI step is missing or returns something that fails validation, the site runs its own analyzer instead and
records which one produced the result (`AnalysisRun.mode`: `external` for Make, `live` or `mock` for the site).

## Site side
Settings → **מיילים דרך Make** → create a key (shown once). Messages are processed only for landlord e-mail
addresses you entered on an apartment; an unknown sender is dropped and reported as awaiting approval.

## Request the HTTP module sends
`POST https://studentnest-ai.yoavziv3.workers.dev/api/ingest/webhook`, header `Authorization: Bearer sna_…`,
`Content-Type: application/json`:

```json
{
  "agent": "make/gmail-landlords",
  "chats": [],
  "messages": [{
    "externalChatId": "{{1.from.address}}",
    "chatTitle": "{{1.from.name}}",
    "counterpartEmail": "{{1.from.address}}",
    "externalId": "{{1.id}}",
    "direction": "inbound",
    "senderLabel": "{{1.from.name}}",
    "subject": "{{1.subject}}",
    "body": "{{1.textContent}}",
    "sentAt": "{{formatDate(1.date; \"YYYY-MM-DDTHH:mm:ssZ\")}}",
    "extractedBy": "make/<model name>",
    "extraction": { …JSON produced by the AI step, see schema below… }
  }]
}
```
`externalId` is the Gmail message id, which makes re-runs idempotent.

## AI step output (must match `ExtractionSchema`, `lib/ai/schema.ts`)
`summary_he`, `detected_intent` (`VIEWING_PROPOSAL | VIEWING_CONFIRMATION | VIEWING_CANCELLED | AVAILABLE | UNAVAILABLE |
PRICE_OR_TERMS | NEGOTIATION | CONTRACT_SENT | QUESTION | GREETING_OR_SMALLTALK | OTHER`), `proposed_status` (or null),
`facts[]` (`field`, `value`, `evidence_quote`), `next_actions[]` (`title_he`, `due_at`), `confidence` (0 to 1),
`needs_human_review`, `review_reason_he`. The prompt used by the site is in `lib/ai/prompt.ts` (version in
`PROMPT_VERSION`); reuse it as the system prompt of the Make AI step so both paths behave the same.

## Saved definition and evidence for the course
Export the scenario blueprint from Make (⋯ → Export Blueprint) and keep it next to this file. Run it on at least
three different e-mails and record date, input, output, duration and what changed; the **site** keeps its own record
of each run in the ingestion log and analysis table.
