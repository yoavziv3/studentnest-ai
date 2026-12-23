# Testing

## Automated

```bash
npm test
```
Vitest creates a fresh `prisma/test.db`, applies migrations and seeds, then runs:

- `tests/status.test.ts` — enum/labels, forward-transition rule, phone/email normalization
- `tests/pipeline.test.ts` — end-to-end MOCK pipeline:
  1. run 1: viewing proposal → `VIEWING_PROPOSED`, `viewingConfirmed=false`, viewing time stored, 1 AI task
  2. run 1 again: 2 duplicates skipped, zero new tasks/audit events/messages
  3. run 2: "already rented" → pending proposal only; approving it sets `UNAVAILABLE`
  4. run 3: unknown sender → unlinked + review notification, **no candidate changed**; explicit confirmation →
     pending proposal, status stays `VIEWING_PROPOSED`
  5. run 4: contract email → `CONTRACT_RECEIVED` proposal + 2 tasks
  6. every analysis stores model + prompt version; every run is closed with counters

## Demo runs with evidence

```bash
npm run demo:run                      # writes docs/run-evidence/<timestamp>-<run>.md/.json
```
Each file records date, input messages, AI mode, validated JSON outputs, proposals, CRM before/after diff,
audit events, errors and the step log. The script re-runs run 1 at the end to document idempotency.
With `ANTHROPIC_API_KEY` set the same command performs real model calls (mode `live`, model id and token
counts are recorded).

## Manual QA checklist

1. Sign in (demo user) → overview shows real counts (no fabricated metrics).
2. הדירות שלי: add an apartment (modal), drag a card between columns, switch to list view and change status
   from the dropdown, open a card.
3. Detail: add note, add/edit/complete/dismiss task, set viewing time, approve/reject a proposal, archive.
4. הגדרות: run WhatsApp demo sync, then Gmail demo sync; check the review queue shows the unknown number and
   that linking it to an apartment works; verify "Live/Demo/Disconnected" badges.
5. ניתוח חוזים: upload each PDF in `fixtures/contracts/` (balanced, burdensome, missing/contradicting). Check that
   every one of the 15 topics has a row, that quotes are marked verified, that 2027–2028 dates are not marked
   "לא ניתן לאימות", that contract 3 is marked partial with two contradictions, that the DOCX downloads and
   opens right-to-left, and that approved questions reach the apartment card as a task.
6. Mobile width: nav collapses to a scrollable tab strip; board scrolls horizontally.

Verified on 2026-11-22 in the built-in browser at 1440×900 and 375×812.
