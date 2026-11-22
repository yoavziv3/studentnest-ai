# StudentNest AI — Claude Code Master Build Prompt

You are the lead engineer, product designer and technical architect for **StudentNest AI**, a Hebrew-first, RTL student apartment rental workflow web application for students in Be'er Sheva, Israel. Build the application in the current repository. Do not stop at a plan or a mockup: implement the project, run it, test it, and explain how to operate it. If tools, credentials, or integrations are missing, implement a working demo using fixtures and clearly mark the integration as disconnected. Never fake successful external connections or pretend you read real messages.

## 0. Scope and priorities

**ACTIVE, FUNCTIONAL NOW:** Apartment CRM, fixture-based apartments, conversations, message ingestion and AI analysis, statuses, tasks, audit timeline, provider connections, and a path to WhatsApp via Circles and possibly Instinct, plus Gmail when configured.

**VISIBLE, NON-FUNCTIONAL PLACEHOLDERS:** Apartment discovery/map, user preference matching/recommendations, AI personal agent/outbound communications, rental contract analysis, and any analytics not backed by CRM data. These screens must exist as attractive, finished-looking UI shells but their unfinished controls must be disabled and clearly labelled "בקרוב" / "Coming soon"; they must not give the impression that external collection, legal analysis, or messaging works.

Design every module with stable interfaces so the three classmates can implement the other AI processes separately later. Do not build the other classmates' backend features. Avoid spending time on Facebook scraping or contract AI now.

## 1. Product vision and user journey

StudentNest AI is an end-to-end rental journey platform: discover apartments -> analyze listing information -> rank by personal preferences -> alert users -> contact landlords with an AI assistant -> manage all candidate properties and conversations in a CRM -> examine rental contracts with an AI contract advisor. The four course processes are:
1. AI listing extraction/cataloging/matching (placeholder now)
2. AI conversation CRM management (build now)
3. AI personal assistant for landlord communication (placeholder now)
4. AI rental agreement analysis (placeholder now)

Student journey for active CRM:
- A student registers/signs in and sees an elegant dashboard.
- Student adds a candidate apartment manually or selects one of the seeded demo apartments.
- Each candidate is a unique **user-apartment relationship** (not the apartment globally) and starts with a status, landlord contacts, notes and follow-ups.
- Student optionally connects Gmail and/or a WhatsApp integration, then individually chooses which contacts/conversations may be processed.
- Authorized new messages are ingested, linked to the right candidate, analyzed, and reflected as a summary, suggested status and task.
- AI proposes changes, but uncertain or high-impact changes require approval. Original evidence and timestamps remain accessible.
- User can switch between Kanban, list, and apartment-detail views, review change history and edit states manually.

## 2. Design system and attached images — mandatory visual references

Before coding, inspect ALL reference images in the repository's `references/` folder:
- `references/01-dashboard.png`: overall layout and dashboard composition.
- `references/02-discover-map.png`: crucial discovery/search UI concept, including a large map displayed next to cards and filters.
- `references/03-crm-kanban.png`: PRIMARY CRM visual reference; use its board spacing, cards, summary metrics and visual hierarchy.
- `references/04-contract-advisor.png`: future contract tab placeholder design.
- `references/05-original-map-inspiration.png`: user's original favorite map-and-list concept, informing the future discovery tab.

These are inspiration images, not pixel-perfect requirements or datasets. Do NOT reproduce garbled Hebrew strings that appear in the AI-generated imagery. Write correct, idiomatic Hebrew. Preserve the aesthetic across ALL pages: deep forest green (#123E32 or close), warm ivory/off-white background, muted sage/teal accents, thin borders, soft shadows, rounded cards, generous whitespace, polished real-estate photography when available, readable charts and icons. Premium, calm, trustworthy SaaS aesthetic — not an admin template with crowded widgets.

ALL user-facing interface text must be in Hebrew and layout RTL (`lang="he"`, `dir="rtl"`). Use a web-safe/readable Hebrew-capable font, proper line heights, logical CSS properties, LTR isolation for emails, phone numbers, code, numbers and prices. Ensure nav, forms, Kanban and modals work RTL. Responsive desktop-first with useful mobile fallback. Make the common top navigation or right-side navigation coherent and reusable. Hero and header design should look cohesive with the references.

Navigation tabs, all visible:
- `סקירה כללית` — live CRM counts and follow-up tasks, a small "upcoming activity" panel; no fabricated live metrics.
- `חיפוש דירות` — future discovery page, polished static UI including filter column, listing cards and a Be'er Sheva map *visual placeholder*. Clearly label map/listings as demo and do not implement actual discovery or real-time listings. If using a map provider, configure later; avoid unauthorized APIs and billing by default.
- `הדירות שלי` — WORKING CRM Kanban/list/detail.
- `העוזר האישי` — future agent placeholder with polished chat layout, disabled send, explanatory message.
- `ניתוח חוזים` — future contract analyzer placeholder with design reference, disabled upload and no simulated legal advice.
- `הגדרות וחיבורים` — functional CRM connection settings and permission controls.

Every future screen needs informative empty states, a graceful "coming soon" banner and integration-ready component boundaries.

## 3. Active CRM — functional specification

### Candidate apartments
Create/edit/archive apartments and track per-user `candidate_id` distinct from global `apartment_id`. Seed 5 realistic fictional apartments with fictional landlords; use safe example contact addresses and dummy phone numbers. Property fields: address, neighborhood, monthly_rent, room_count, sqm, furnished, listing_source, listing_url, description, landlord_name, landlord_phone, landlord_email, notes, created_at. Address is not proof of actual listing. A user can store multiple candidate apartments; another user can track the same apartment independently.

### Board and statuses
A polished drag-and-drop Kanban view plus list view, with stages `SAVED`, `CONTACT_PLANNED`, `CONTACTED`, `WAITING_RESPONSE`, `VIEWING_PROPOSED`, `VIEWING_CONFIRMED`, `NEGOTIATING`, `CONTRACT_RECEIVED`, `SIGNED`, `REJECTED`, `UNAVAILABLE`. Define a single validated enum and a friendly Hebrew label for each. Permit manual status edits and log them. Avoid auto-confirming proposed viewing times; `VIEWING_PROPOSED` and `VIEWING_CONFIRMED` are distinct.

Apartment detail drawer/page contains: property photo/placeholder, core details, matching landlord contacts, conversation timelines, source messages, AI summaries, proposed changes with evidence, manual notes, tasks, upcoming viewing, and full audit history.

### AI conversation processing
Handle new or imported EMAIL and WHATSAPP messages. For each message, process content (including Hebrew), extract structured facts and produce stable JSON, e.g.:
```json
{
  "candidate_id": "candidate-001",
  "source": "whatsapp",
  "message_external_id": "message-123",
  "summary_he": "בעל הדירה הציע סיור ביום שלישי בשעה 17:00.",
  "detected_intent": "VIEWING_PROPOSAL",
  "proposed_status": "VIEWING_PROPOSED",
  "facts": [{"field": "viewing_time", "value": "2026-12-01T17:00:00+02:00", "evidence_message_id": "message-123"}],
  "next_actions": [{"title_he": "לאשר את שעת הסיור", "due_at": null}],
  "confidence": 0.87,
  "needs_human_review": true
}
```
The example is illustrative, not an actual event. Use an LLM for unstructured extraction, intent classification and summaries; use deterministic code for identifier linking, schema validation, date parsing, duplicate detection, business rules, status transition validation, task persistence and notifications. Prefer Zod or equivalent validation and typed services. Never invent facts absent in messages. Keep snippets/evidence provenance. When messages conflict with existing fields, ask for confirmation before overwriting. Never make claims of appointments confirmed unless the other person actually confirmed.

Match by email/thread IDs, normalized phone (E.164 if possible), explicitly selected conversation ID and existing contact records; handle ambiguous contacts by flagging review, never guess. Message idempotency on provider + external message ID; duplicate imports should not repeat tasks or status changes. Support updates with `last_sync_cursor` / timestamp and show "last synced".

### Tasks/notifications
Generate suggested follow-up tasks such as viewing confirmation, checking extra charges, reviewing lease, reminders. Allow user to accept/dismiss/edit them. Notifications in web app; no outbound messaging automatically. Respect timezone Asia/Jerusalem and store UTC timestamps with proper conversions.

### Control, privacy, security
Per-user access control, RLS when using Supabase, audit logs, minimal OAuth scopes, encrypted tokens at rest, server-side-only secrets, no raw provider keys to frontend or localStorage. Consent and chat-level allowlist are mandatory, including ability to disconnect and delete imported data. Mask personal details in demo fixtures. Exclude unrelated personal chats. Implement read-only ingestion in V1. No auto-send from WhatsApp, Instinct, or Gmail, even if provider offers write capability. Provide user approval for any future send feature. Avoid promising that a third-party connection complies with every provider policy; document risks and do not circumvent access restrictions.

## 4. WhatsApp and Instinct — feasibility and implementation requirements

This is the highest-priority research-and-integration spike. **Do not assume Instinct provides a public developer API or that the product can remotely instruct each user's Instinct instance.** Instinct is a distinct assistant; access to the assistant via WhatsApp is NOT automatically equivalent to programmatic access to the user's private chats or to an external CRM callback. Each user would need their own approved connection if using it.

Investigate and document a legitimate connection path:
- Circles documentation: `https://usecircles.app/en/api-mcp-docs`
- API schema: `https://app.usecircles.app/api/openapi.json`
- Agent info: `https://usecircles.app/en/agents/instinct`
- Circles publishes a remote MCP interface and a JSON HTTP API for chats individually permitted by users. Circles describes a connection to Instinct, but a Circles→Instinct setup does **not** prove a StudentNest→Instinct public API.
- Preferred practical route to the CRM **if authorized:** User WhatsApp -> user-approved Circles chat permission -> StudentNest server-side Circles API adapter -> polling/change detection -> ingestion -> AI analysis -> CRM.
- Optional Instinct route: User WhatsApp -> Circles -> user's Instinct. Integrate Instinct into the CRM **only if an officially documented way exists to call that user's agent and receive structured callbacks**. If not, show "Instinct connection: unsupported for automated CRM sync" and still build the direct Circles path. No invented Instinct SDK/endpoints, no automated browser session hijacking, no unofficial scraping or bypass of provider controls.
- Circles connection may grant read/write by default: enforce least privilege and instruct user to set relevant chats to READ-ONLY or hide all others before testing. Never turn on writing automatically.
- First build a `MockWhatsAppProvider`, then an interface `IMessageProvider` and `CirclesWhatsAppProvider` using verified endpoint shapes from the current OpenAPI schema. Don't hardcode speculative request schemas; verify them while connected. If unable to retrieve docs, ship the provider disabled with explicit setup TODO rather than guessing.
- Detect updates via supported provider activity/catch-up or authorized polling. Verify whether webhooks exist; if not use scheduled polling. Respect rate limits and no-sync errors, record provider health, and don't imply a webhook exists if not documented.
- Real live sync requires user consent and credentials; demonstrate a fully working fixture pipeline without needing personal account credentials.
- A contact phone number identifies a possible conversation but does NOT grant permission to read it. Check chat allowlist and cross-check identity before processing.
- Provider failures, access revocation, expired subscriptions, rate limits and disconnects must be visible as meaningful states. Avoid hidden retry loops.

## 5. Gmail — optional working adapter when credentials exist

Use official Gmail OAuth with minimally necessary scopes. New mail can be detected using Gmail API `users.watch` with Google Cloud Pub/Sub and mailbox history, or via a documented authorized polling path for the MVP. Never assume push delivers full message content; fetch permitted changed messages using history/message IDs. `watch` requires renewal and operational setup. Record sync cursor and deduplicate by external message ID. Track property conversation threads when possible. Filter to selected landlord addresses/threads and require per-user consent; do not read unrelated mail. Store revocable OAuth tokens encrypted, backend only. Provide a mock Gmail provider for demos. Clearly show connected / needs setup / permission denied / offline states. If Google verification or billing requirements block a public rollout, still deliver a working test-account demo and document the remaining steps.

Reference: `https://developers.google.com/workspace/gmail/api/guides/push`.

## 6. Technical architecture

Use a beginner-friendly maintainable stack: Next.js App Router + TypeScript + Tailwind + shadcn/ui + Lucide icons; Supabase Postgres/Auth/RLS if credentials are provided; Prisma or Supabase migrations; Zod for validation. Prefer one coherent full-stack app instead of many services. A lightweight worker/scheduled function can poll messages; n8n is optional if it adds demonstrable value, but don't require n8n merely for the UI. Use a provider interface for `MockProvider`, `GmailProvider`, `CirclesWhatsAppProvider` and a clearly unsupported `InstinctBridge` unless verified. Implement server APIs and migrations for:

- users/profiles
- apartments (global)
- user_apartment_candidates (per-user pipeline)
- landlord_contacts and user-approved chat allowlist
- connections (provider, state, permissions, secret reference)
- conversations and messages with dedup keys
- ai_extractions / analysis_runs with model version, prompt version, structured output and validation errors
- tasks/reminders
- status_change_history / audit_events
- ingestion_runs (trigger, start/end time, input count, output count, failures, latency)

Separation: `/lib/integrations`, `/lib/ai`, `/lib/crm`, `/lib/db`, `/app/(dashboard)`, `/components/crm`, `/fixtures`, `/tests`, `/docs`. Avoid coupling to pending classmates' implementations. Expose a documented `POST /api/integrations/listings/upsert` contract (or typed service) for future apartment ingestion, and contract-processing hook for stage `CONTRACT_RECEIVED`; do not implement those engines yet.

If no Supabase credentials available, create a local development persistence layer (SQLite or other easy local DB) that really persists, with a documented migration path to Supabase. Do not use in-memory data for core CRM persistence. For any hosted multi-user functionality, enforce proper authentication and authorization rather than bypassing it for speed.

## 7. Course deliverable constraints

This is for an Information Systems Foundations course. The personal CRM process must be independently runnable and demonstrable BEFORE the other classmates finish their modules. Build a REPEATABLE process with:
1. Defined external input: new fixture file or email/chat message, not a one-off pasted chat answer.
2. Saved/exportable definition: code, structured prompt, provider adapter, migration, versioned workflow.
3. Fixed output: JSON validation + persistent database rows + timestamped log.
4. Three documented runs with different inputs and observations.
5. Transferability: another team member can follow instructions and reproduce a similar result.

Include a real AI call in the test path when environment credentials permit (not a fake label over rule-based logic). When no model key is configured, leave AI mode clearly disconnected and supply deterministic recorded fixtures strictly labeled MOCK, plus an `.env.example`. Provide a test harness that can run three fixtures and produce `docs/run-evidence/` with dates, inputs, outputs, duration, differences, errors. Also create one automated end-to-end demo trigger -> ingestion -> AI (or explicitly labelled fixture/mock mode) -> validation -> CRM update -> audit log, with repeat run on distinct data. Human review rules for uncertain changes are separate from fully automatic logging/ingestion.

Document separation of AI and deterministic processing, operational cost for 100 runs, failure cases, limitations, security/privacy, instructions and a concise architecture diagram. The four teammates must be able to integrate their parts later.

## 8. Implementation milestones and acceptance criteria

Deliver incrementally:
A. Inspect repository and refs; create project architecture and docs.
B. Build polished RTL shell, all five tabs, complete functional CRM and responsive layout.
C. Add seeded apartment records and persistent candidate pipeline; edit/reorder board.
D. Build conversation-ingestion service, schema-validated AI extraction, status suggestions, tasks, timeline and audit log.
E. Add mock WhatsApp/Gmail adapters; verify Circles OpenAPI, implement safe authorized direct API integration if possible, otherwise disabled connector with concrete instructions and reasons; separately document Instinct feasibility.
F. Add Gmail OAuth/watch or polling adapter only with valid setup and documented permissions; otherwise disconnected mode.
G. Tests, 3 exercise input fixtures, instructions, env sample, screenshot/visual QA.

Nonnegotiable acceptance criteria:
- App starts locally with one documented command and no missing imports.
- One demo student can create/edit apartment candidates, move Kanban cards, add notes and tasks.
- Three different sample conversations cause three different evidence-backed outputs; ambiguous mapping never updates an arbitrary apartment.
- Re-ingesting a message causes no duplicated tasks or status changes.
- A landlord's proposed tour is NOT misrepresented as confirmed.
- The setup screen clearly explains per-chat permissions; credentials stay server-side.
- Visible "Live" vs "Demo" vs "Disconnected" badges are accurate; never simulate live data as real.
- All other student modules are visual placeholders only.
- Strong Hebrew RTL visual match to `references/` and good mobile behavior.
- Include a README, architecture diagram, API spec, security notes, setup guide, limitations, and testing instructions.

## 9. Working style

First inspect the project and provided reference images. Produce a short plan with milestones, then START implementing immediately. Use established libraries and documentation; do not invent API contracts. Make sensible decisions autonomously, and only request user input when a secret/OAuth approval is truly needed. Never ask users to paste passwords or personal WhatsApp sessions into prompts. Preserve working states, run tests, fix errors, and leave a working implementation plus a short list of exact steps to enable real integrations.

**Final instruction:** Prioritize a CRM that genuinely works from end to end over superficially working integrations or extra page polish. Implement real logic, persistent data, logging and safe provider boundaries. Keep the other 3 AI business processes as stunning but unimplemented UI placeholders. When an integration is impossible with documented capabilities, tell us clearly instead of fabricating it.
