# Make scenario: landlord e-mails into the CRM

This is the **workflow-automation process** (course category 1). A Make scenario receives a landlord e-mail, runs an
**AI step** that extracts structured facts from it, and posts the result to the site. The site validates the
extraction with the same Zod schema as every other source and applies the deterministic business rules
(dedupe, linking to the apartment by e-mail, status rules, tasks, audit log).

```
Webhooks: Custom webhook ──► Make AI Toolkit: Simple Text Prompt ──► HTTP: Make a request ──► CRM
      (e-mail fields)            (Claude Haiku 5.5, JSON answer)      POST /api/ingest/webhook   (validate, rules, audit)
```

Scenario name in Make: **StudentNest – landlord email to CRM**, scheduling "immediately" (runs on every delivery).
Saved definition: [make-blueprint.json](make-blueprint.json) (import it in Make with ⋯ → Import Blueprint; the key and
the account-specific ids are placeholders).

| Part | Who does it |
|---|---|
| Trigger, mapping, JSON escaping, delivery | Make (no code) |
| Understanding the e-mail: intent, facts with quotes, suggested status, confidence | AI step inside Make |
| Validation, de-duplication, linking, status transitions, tasks, notifications, audit | Site code (deterministic) |

If the AI answer is missing, is not JSON, or fails validation, the site runs its own analyzer instead and records
which one produced the result (`AnalysisRun.mode`: `external` for Make, `live` or `mock` for the site).

## Module 1: trigger (external input)
A custom webhook that accepts one e-mail as JSON:

```json
{ "id": "<unique message id>", "from_name": "…", "from_email": "…", "subject": "…", "body": "…", "date": "2026-11-24T21:40:00+02:00" }
```
`id` becomes `externalId` on the site, so sending the same e-mail twice does not create a second message.
`date` must be ISO 8601 with an offset.

The webhook address is a secret of the Make account (anyone who has it can spend AI credits); it is not stored in
this repository. To feed real mail, either replace module 1 with **Gmail: Watch emails** (needs a Gmail connection
in Make; map `from.address`, `from.name`, `subject`, `textContent`, `id`, `date`), or swap it for a Make **mailhook**
and auto-forward landlord mail to it.

## Module 2: AI step
Make AI Toolkit → *Simple Text Prompt*, connection "Make's AI Provider", model **Claude Haiku 5.5**. The prompt asks
for a single JSON object matching `ExtractionSchema` (`lib/ai/schema.ts`):
`summary_he`, `detected_intent` (`VIEWING_PROPOSAL | VIEWING_CONFIRMATION | VIEWING_CANCELLED | AVAILABLE | UNAVAILABLE |
PRICE_OR_TERMS | NEGOTIATION | CONTRACT_SENT | QUESTION | GREETING_OR_SMALLTALK | OTHER`), `proposed_status` (or null),
`facts[]` (`field`, `value`, `evidence_quote`), `next_actions[]` (`title_he`, `due_at`), `confidence` (0 to 1),
`needs_human_review`, `review_reason_he`. Viewing times must be ISO 8601 with the Israel offset, resolved from the
sent timestamp; rent as digits only. The full prompt text is in the blueprint.

Difference from the site's own analyzer (`lib/ai/prompt.ts`): the Make step sees only the single e-mail, not the
apartment's known rent, current status or earlier messages.

## Module 3: delivery
`POST https://studentnest-ai.yoavziv3.workers.dev/api/ingest/webhook`, header `Authorization: Bearer sna_…`
(key created on Settings → **מיילים דרך Make**, stored hashed on the site; revoking it there cuts the scenario off).
The body is built from a Make **data structure**, so quotes and line breaks in the e-mail are escaped by Make:

```json
{
  "agent": "make/landlord-email",
  "messages": [{
    "externalChatId": "{{1.from_email}}",
    "chatTitle": "{{1.from_name}}",
    "counterpartEmail": "{{1.from_email}}",
    "externalId": "{{1.id}}",
    "direction": "inbound",
    "senderLabel": "{{1.from_name}}",
    "subject": "{{1.subject}}",
    "body": "{{1.body}}",
    "sentAt": "{{1.date}}",
    "extractedBy": "make/claude-haiku-5-5",
    "extraction": "{{2.answer}}"
  }]
}
```
`extraction` is the model's answer as text; the site parses it (a ```` ```json ```` fence is tolerated) and validates it.
Messages are processed only for landlord e-mail addresses entered on an apartment; an unknown sender is dropped.

## Documented runs (24.11.2026, live site, demo apartments)
| # | Time | Input (sender, content) | AI output | Duration | What changed on the site |
|---|---|---|---|---|---|
| 1 | 21:39:42 | אבי פרץ: viewing offered Thursday 26.11 17:30, rent 3,400 | `VIEWING_PROPOSAL`, confidence 0.9, 3 facts | 7.3 s | card `SAVED → VIEWING_PROPOSED`; rent 3,400 vs. known 2,950 → pending proposal; viewing time given as free text → pending proposal (prompt fixed afterwards, see run 4) |
| 2 | 21:39:56 | רונית שלו: offers 3,200 for a two-year contract | `NEGOTIATION`, confidence 0.85 | 5.9 s | card `SAVED → NEGOTIATING`; rent conflict → pending proposal; task created |
| 3 | 21:40:10 | unknown sender `stranger@example.org` | (produced, not used) | 4.6 s | nothing stored: sender is not a landlord of any apartment |
| 4 | 21:41:24 | אבי פרץ: confirms "Thursday at 17:30" | `VIEWING_CONFIRMATION`, viewing time `2026-11-26T17:30:00+02:00` | 7.0 s | card `VIEWING_PROPOSED → VIEWING_CONFIRMED`, viewing time set and marked confirmed |

Each run used 3 Make operations and about 3.5 credits. All four analyses are stored with `mode = external`,
`modelVersion = make/claude-haiku-5-5`, `validated = true`. Earlier attempts on the same evening failed before
reaching the site logic (missing AI connection, missing HTTP defaults, hand-built JSON broken by a `"` in `ש"ח`);
they are visible in the scenario's execution history in Make and led to the data-structure body above.

Not tested yet: a real mailbox as the trigger, and the transfer test (importing the blueprint into another account).
