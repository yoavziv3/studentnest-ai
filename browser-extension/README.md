# StudentNest listing collector (Chrome extension)

Feeds the apartment-discovery scenario (process 1) with real listings. It reads pages **your own Chrome already
shows** — Facebook groups and Yad2 search results that you list in its settings — and posts each new listing to the
scenario's webhook as `{listing_text, source, source_url}`, the same shape used in the manual tests.

```
your Chrome (your session) ──► content script reads posts on configured pages ──► background: de-dupe, filter, daily cap
                                                                                      │ POST listing_text
                                                                                      ▼
                                                              Make webhook of the discovery scenario ──► … ──► site «דירות חדשות»
```

## Install
1. Chrome → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose this folder.
2. Open the extension's **הגדרות** (options): paste the webhook URL of the discovery scenario, add the Facebook group
   URLs and the Yad2 search URL, choose which ones get automatic visits, save.
   Instead of typing the webhook, you can put it in `config.local.json` in this folder (git-ignored):
   `{"webhookUrl": "https://hook…make.com/…", "dailyCap": 3, "sources": [{"url": "…", "auto": false}]}`. It is read when
   the extension loads; each part is used only while the settings page has no value for it.
3. Open one of the pages and press **כמה מודעות בעמוד?** in the popup. A number above zero means the page is read correctly.

## Modes
- **Passive:** while you browse a configured page, new posts are picked up as they appear.
- **Automatic visit** (per source): a background tab opens a few times a day at varying times inside the hours you
  set, scrolls a few screens, collects, and closes. Chrome must be open. Defaults: Facebook 3/day, Yad2 6/day.
- **Manual:** "אסוף מהלשונית הזו" in the popup.

## What it does and does not do
- Reads only configured groups/searches; on every other Facebook page the script does nothing.
- No posting, liking, messaging or opening posts. The one click it can make is "עוד" ("See more") on long posts, so
  the phone number at the end is not cut off; this can be turned off in the settings.
- Stops and notifies you when Facebook shows a login/checkpoint page or Yad2 shows a robot check. It does not retry.
- De-duplicates locally (Yad2 by item id, Facebook by post text), drops "looking for an apartment" posts and
  questions, and respects a daily cap (default 20) because every listing costs Make operations and an AI call.
- Stores the webhook URL and the list of seen listings only in this browser (`chrome.storage.local`).

## Limits to know
- Automated collection is against Facebook's terms of service even at this scale; the risk is to the Facebook
  account used in this browser. Yad2 search needs no login, so there the worst case is a robot check.
- **Yad2 contact.** Result cards have no contact, so (setting on by default) each new listing's own page is opened
  in a background tab, one at a time with a pause between, to read the advertiser's name, the description, which
  amenities exist and which are greyed out, and the WhatsApp number when the page has a WhatsApp button. Nothing is
  clicked. Checked on three live listings: the agency listing had a WhatsApp number; the two private listings had a
  name but no WhatsApp button, and Yad2 marks their phone as *virtual* (a forwarding number behind "הצגת מספר
  טלפון"), which the extension does not reveal. Expect many private listings to arrive with a name and no phone.
- Facebook changes its page structure often. The Facebook reader (`extractFacebook` in `lib.js`) was written
  against the known feed markup and has **not** been verified on a live group; the Yad2 readers were verified on the
  live search page (43 of 43 cards) and on three listing pages. If the popup counts 0 posts in a group, that function is what needs updating.

Logic that does not touch the browser (`lib.js`) is covered by `tests/extension.test.ts`.
