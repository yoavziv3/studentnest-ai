# Mac agent — live WhatsApp ingestion without a linked device

**Why this exists.** WhatsApp has no API for personal chats, and every "live" bridge (Circles, Baileys,
whatsapp-web.js) works as an unofficial linked device, which WhatsApp's terms forbid. The official
WhatsApp app for macOS, however, keeps its messages in a local SQLite file:

```
~/Library/Group Containers/group.net.whatsapp.WhatsApp.shared/ChatStorage.sqlite
```

`mac-agent/agent.mjs` reads that file **read-only** (via the system `sqlite3`), takes only the chats you
list in its config, and pushes new text messages to the site's `POST /api/ingest/webhook`. It never talks
to WhatsApp, creates no linked device, and cannot send anything. Both sides of the conversation are
captured, with WhatsApp's own message ids (exact de-duplication) and full text. When the Mac was off,
WhatsApp Desktop syncs the backlog on launch and the agent catches up automatically.

Limits: the Mac must be on with WhatsApp Desktop running for live updates (otherwise there is a delay,
not a loss); text messages only (media, voice notes are skipped); chats whose jid ends with `@lid` carry
no phone number; the agent resolves them from WhatsApp's own address book (`ContactsV2.sqlite`, same folder,
only the rows of the site's landlord phones), and a chat that is still not found can be mapped explicitly on the
Settings page.

**Only messages from the moment the apartment was added.** The site tells the agent when each apartment was
added (`addedAt` on `GET /api/agent/contacts`), and the agent sends only messages of that landlord's chat dated
from then on. Earlier messages of the same chat never leave the Mac. `historyDays` in the config applies only to
chats listed by hand in `config.json`.

## Setup (≈5 minutes)
1. Install WhatsApp for Mac from the App Store, sign in (QR), and let it finish syncing. Tick "open at login".
2. On the site: **הגדרות וחיבורים → וואטסאפ דרך סוכן במק → יצירת מפתח לסוכן**. Copy the key (shown once).
3. In the project folder: `cp mac-agent/config.example.json mac-agent/config.json` and fill `siteUrl` + `apiKey`.
   **You do not need to list chats.** Every cycle the agent calls `GET /api/agent/contacts`, takes the landlord
   contacts you entered on the site (phone, name), and finds the matching WhatsApp chats itself: by phone
   (`<E.164 without +>@s.whatsapp.net`), then by exact contact name (covers `@lid` chats without a phone).
   Chats matched this way are approved automatically on the site and mapped to that apartment, because you
   entered the contact yourself. The optional `chats` array adds explicit jids (`node mac-agent/agent.mjs list`
   shows them); those still need approval on the Settings page.
4. Test once, then install as a background LaunchAgent:
   ```bash
   node mac-agent/agent.mjs once
   mac-agent/install.sh
   ```
5. Back on the site, the card shows the agent's last report, the auto-approved chats (mapped to apartments)
   and any discovered chats still awaiting approval. Messages from unapproved chats are dropped and reported
   back to the agent as `notAllowlisted`.

Logs: `mac-agent/agent.log`. Stop: `launchctl unload ~/Library/LaunchAgents/ai.studentnest.mac-agent.plist`.
Rotate the key any time from the Settings page (the old one stops working immediately).

## Security
- The key is random (`sna_` + 192 bits) and stored on the server only as a SHA-256 hash.
- The agent config/state/log are git-ignored. Only configured chats are ever read from the database.
- The site processes only chats approved in its own allowlist; the agent's list is not trusted alone.
- The endpoint validates the payload with Zod and runs the normal pipeline (dedupe, linking, AI, rules, audit).

## Contacts endpoint (`GET /api/agent/contacts`)
Same bearer key. Returns `{ contacts: [{phone, name, candidateId, address}], approvedChatIds: [] }`.

## Webhook contract (`POST /api/ingest/webhook`)
Header `Authorization: Bearer sna_…`. Body: `{ agent, host?, chats: [{externalChatId, title, counterpartPhone?}],
messages: [{externalChatId, chatTitle, counterpartPhone?, externalId, direction, senderLabel, body, sentAt}] }`.
Response: `{ ok, runId, inputCount, outputCount, skippedCount, failures, notAllowlisted }`.
Any other push source (Android automation, Telegram bot) can use the same contract.
