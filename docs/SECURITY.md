# Security & privacy

- **Per-user isolation:** every query is scoped by `userId` (sessions in `lib/auth`). On Supabase, add RLS (see ARCHITECTURE).
- **Consent per chat:** `ChatAllowlist` is mandatory; `fetchNew` receives only allowlisted chat ids. A landlord's
  phone number in a contact record is *not* consent to read the chat. Users can disable/remove entries any time.
- **Read-only ingestion:** no adapter exposes send/reply/react even though Circles and Gmail offer write scopes.
  Any future send feature must add an explicit per-message approval step.
- **Secrets:** API keys / refresh tokens are encrypted at rest with AES-256-GCM (`SECRETS_KEY`) and never leave the
  server; the browser only sees "key saved". `.env` is git-ignored.
- **Least privilege:** Gmail scope `gmail.readonly`; Circles users are instructed to set chats to *read only*.
- **Disconnect & delete:** Settings → ניתוק optionally deletes all imported conversations/messages of that provider.
- **Human-in-the-loop:** high-impact statuses, conflicts, money/contract topics and low-confidence results never
  auto-apply; proposals keep the original message as evidence.
- **Audit:** every status/field/task/proposal change is logged with actor (`user|ai|system`) and timestamp.
- **Demo data:** fictional landlords, `example.com` emails, `05X-555-000N` numbers.
- **Risks / not covered:** no rate limiting on login; no CSRF token beyond SameSite cookies; SQLite file is
  unencrypted; third-party policy compliance (WhatsApp ToS for linked-device agents) is the user's responsibility
  and is not guaranteed by this project; the live model receives message text (configure data retention with
  your provider accordingly).
