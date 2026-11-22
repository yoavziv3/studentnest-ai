# Integrations

All adapters implement `IMessageProvider` (`lib/integrations/types.ts`) and are **read-only**. No code path
in this repository can send a message through any provider.

## WhatsApp via the Mac agent (recommended for iPhone users)

See [MAC_AGENT.md](MAC_AGENT.md): a read-only reader of the official WhatsApp Desktop database pushes approved
chats to `POST /api/ingest/webhook`. Live while the Mac is on, both sides of the chat, exact message ids,
automatic catch-up, no linked device and no third-party service.

## WhatsApp via Circles — verified facts (2026-11-22)

Sources: https://usecircles.app/en/api-mcp-docs · https://app.usecircles.app/api/openapi.json (spec 2.4.0, 2026-11-19) ·
https://usecircles.app/en/agents/instinct

- Circles links the user's WhatsApp as a *linked device* (QR, like WhatsApp Web) and exposes the chats the
  user opens to agents through an HTTP API (`https://app.usecircles.app/api/v1/agent/*`) and a remote MCP
  server (`/api/mcp`).
- **Per-chat permission:** each chat is *hidden*, *read only* or *read and send*, set on the Chats page in Circles.
  **Default for a newly linked number is read-and-send** → our setup instructions tell the user to switch
  relevant chats to **read only** and hide everything else *before* pasting a key.
- **Auth:** `Authorization: Bearer circ_…` (minted on the Agents page, shown once, optional expiry) or OAuth 2.1
  (scopes `chats:read`, `media:read`, `chats:send`). We store the key encrypted (AES-256-GCM, `SECRETS_KEY`).
- **Endpoints we use:** `GET /api/v1/agent/allowed_chats` (chat list + access level), `GET /api/v1/agent/activity?since=`
  (which chats moved), `GET /api/v1/agent/catch_up?since=&chat_ref=` (messages: `id, at_iso, body, from, fromMe,
  from_phone, chat_ref, chat`). Pagination via `pagination.next_url` (followed unchanged).
- **No webhooks are documented.** Detection is polling: `activity` → `catch_up`. Rate limit: per-minute, `429` with
  `Retry-After`; `403 subscription_ended` when the plan is paused. Both are surfaced as connection states.
- Plans: Free 2 chats (3 months), Plus 10 chats, Pro all chats; 14-day Pro trial.

Setup for a real user: Settings → «וואטסאפ דרך Circles» → follow the 5 steps → load chats → approve only the
landlord chats → «סנכרון עכשיו». Set `CIRCLES_API_KEY` in `.env` only for local testing; the UI path is preferred.

### Instinct — not supported for automated CRM sync

Instinct is a consumer assistant living in WhatsApp that reads the user's chats *through Circles*. There is **no
documented developer API, callback or webhook** to invoke a specific user's Instinct from an external app or to
receive structured results from it. Access to Instinct via WhatsApp is not programmatic access to the chats.
Therefore `lib/integrations/instinct.ts` only declares the boundary as `unsupported`, and the UI says so. The
supported route is the direct Circles adapter above. We did not attempt browser automation or any bypass.

## Gmail

`GmailProvider` uses the official REST API with scope `gmail.readonly`, polling by `after:<epoch>` and
`from:/to:` filters limited to the allowlisted landlord addresses (so unrelated mail is never fetched).
Requires `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` and a per-user refresh token stored encrypted in
`Connection.secretRef`.

Remaining steps to enable it: create an OAuth client in Google Cloud (Web app, redirect
`GOOGLE_REDIRECT_URI`), add the test user, implement the two routes `/api/integrations/gmail/start` and
`/callback` (authorization-code exchange → encrypt refresh token → `Connection.state=connected`). Until then the
card shows **דורש הגדרה** and the demo Gmail connection is used. Google's app-verification is required for a
public rollout; a test account works unverified.

Push alternative (documented, not required for V1): `users.watch` + Cloud Pub/Sub topic; the notification
carries only `historyId`, after which `users.history.list` returns changed message ids to fetch. `watch`
expires after 7 days and must be renewed. See https://developers.google.com/workspace/gmail/api/guides/push.

## Mock providers (demo)

`MockProvider` replays `fixtures/whatsapp/*.json` / `fixtures/gmail/*.json`. It honours the same allowlist and
cursor logic as live providers, so the demo exercises the real pipeline. «איפוס סמן» in Settings replays all
fixtures (duplicates are skipped by the idempotency key).

## Connection states shown in the UI

`connected` (חי) · `demo` (דמו) · `needs_setup` · `permission_denied` · `rate_limited` · `subscription_ended` ·
`offline` · `unsupported` · `disconnected`. "Live" is only shown for a real provider that answered OK.
