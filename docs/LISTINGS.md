# Apartment discovery (process 1) → CRM (process 2)

The discovery process is a separate Make scenario owned by another team member (webhook → OpenAI extraction →
Parse JSON → Data Store de-duplication → Google Sheets). This document is the interface between it and the CRM.

```
discovery scenario, "New Apartment" route ──► HTTP: POST /api/integrations/listings/intake ──► «דירות חדשות» on the site
                                                                                               │ student clicks «הוסף למעקב»
                                                                                               ▼
                                                                          Apartment + Candidate (SAVED) + landlord contact
```
A delivered listing is only a **lead**. No card exists until the student adds it; «לא רלוונטי» hides it.
Once a card has the landlord's phone, the Mac agent finds the WhatsApp chat by that number on its own.

## Where listings come from
The scenario's webhook can be fed by hand, or by the Chrome extension in [`browser-extension/`](../browser-extension/README.md),
which reads configured Facebook groups and Yad2 searches in the student's own browser.

## What to add in the discovery scenario
One module, on the *New Apartment* route after **Google Sheets → Add a Row** (so duplicates never reach the site):

**HTTP → Make a request**
| Field | Value |
|---|---|
| URL | `https://studentnest-ai.yoavziv3.workers.dev/api/integrations/listings/intake` |
| Method | POST |
| Header | `Authorization` = `Bearer sna_…` (created on the site: Settings → **איתור דירות**, shown once) |
| Body content type | `application/json` |
| Body input method | Data structure with a single text field `listing`, mapped to the OpenAI module's **Result** (`{{4.result}}`) |

Using a data structure (not a hand-typed JSON string) matters: Make then escapes quotes and line breaks in the
listing text. The site parses the model's answer itself, so no field-by-field mapping is needed.
Cost: one extra Make operation per new listing.

## Reading the discovery sheet directly
The site can also read the discovery process's Google Sheet ("Apartments Database") without any change to the
scenario. On Settings → «איתור דירות» paste the sheet link; the sheet must be **viewable by anyone with the link**.
The site fetches it as CSV (`/export?format=csv`), never writes to it, and stores every row that is not a lead yet
through the same validation and dedupe as the HTTP route. The link is kept on the user's `listings` connection in
the database, not in this repository.

- **When it runs:** when «הדירות שלי» or «חיפוש דירות» is opened, on every report of the Mac agent, and on
  «סנכרון עכשיו»; at most one read every 5 minutes (the button ignores the limit). There is no scheduler on the
  site, so with the Mac off and the site closed nothing is read until the next visit.
- **Columns** are matched by header name, in the scenario's own field names (`address`, `monthly_rent`, `rooms`,
  `furnished`, `contact_phone`, …). `TRUE`/`FALSE` become booleans, empty cells stay unknown, `features` is split on
  commas. A row without an address is skipped. `match_score`, `status`, `id` and `created_at` are not read.
- **Limits:** a row is identified by its listing URL, or by address + phone. Editing an existing row (a new price)
  does not update a lead that already exists; changing its address or phone creates a second lead. Deleting a row
  does not remove the lead. At most 20 new leads per read; the rest follow on the next read. Positions for the map
  are filled when «חיפוש דירות» is opened.
- **Failure:** a sheet that is no longer shared, or has no `address` column, is recorded as an error on the
  Settings card; existing leads are untouched.

Code: `lib/listings/sheet-sync.ts`; tests in `tests/sheet-sync.test.ts`.

## The shared bank
Listings from the discovery process belong to everyone: what arrives from the **site owner's** sheet, or with the
site owner's «איתור דירות» key (both endpoints), is kept once in `SharedListing` and reaches every account. A
listing pasted on «חיפוש דירות» stays in the account that pasted it.

- **Personal copy:** each account gets its own `ListingLead` (with `sharedId`). Score, alert, draft, «לא רלוונטי»
  and tracking are on the copy, so one student's choices never change what another sees.
- **When it arrives:** a listing from Make is copied at once to the accounts that saved preferences (up to 10),
  each with its own score, alert and draft. Every other account, and every sheet row, gets its copy when the home,
  search or apartments page is opened (up to 40 per visit). A new account therefore starts with everything
  collected so far, without alerts for old listings.
- **Who can feed it:** only the first account opened on the site. A sheet or key of another account feeds that
  account alone, so nobody can plant listings in other accounts.
- **Position:** one map lookup serves all copies.

Code: `lib/listings/shared.ts`; tests in `tests/shared-listings.test.ts`.

## Contract
Request: `{ "listing": <object or JSON text> }` in the scenario's own `ApartmentExtraction` shape:
`source, source_url, address, city, monthly_rent, rooms, size_sqm, floor, furnished, pets_allowed,
shelter_available, brokerage_fee, available_from, distance_to_university_minutes, contact_name, contact_phone,
features[], description`. Only `address` is required; unknown values stay `null`; booleans must be real booleans.

| Response | Meaning |
|---|---|
| `200 {ok, lead_id, created: true, state: "new"}` | stored as a new lead |
| `200 {…, created: false, state}` | already delivered before; nothing changed (`state` = `new`, `added` or `dismissed`) |
| `401` | missing or wrong key (keys for message ingestion are not accepted here, and vice versa) |
| `422 {issues}` | not JSON, no address, or a wrong type (for example `brokerage_fee: 0`) |

## What the site does (deterministic)
- **De-duplication:** by `source_url` when present, otherwise normalized address + phone, the same idea as the
  scenario's Data Store key.
- **Phone:** normalized to E.164 (`0531234567` → `+972531234567`). A number that does not parse is kept as text,
  flagged on the lead, and not attached to the card.
- **Fields without a column** (floor, pets, shelter, brokerage, move-in date, distance, features) become note lines
  on the card under «מתוך המודעה».
- Adding a lead twice returns the same card.

## Where the student sees them
- **«דירות חדשות»** on the apartments page: the newest undecided listings.
- **«חיפוש דירות»** (`/discover`): every delivered listing with deterministic filters (price range, rooms, distance,
  furnished / pets / shelter / no brokerage, free text) and sorting. A listing with an unknown value never passes a
  filter that asks for that value, except distance, where the student chooses. Property type and the AI match
  score are not available yet and stay marked «בקרוב».
- **Map and distance.** Each lead's address is located once with OpenStreetMap's public geocoder (no key; restricted
  to the Be'er Sheva area; tried as written, then without the house number, then without a street-type word) and the
  position is stored on the lead. OSM has no house numbers there, so positions are **street-level**. The distance
  from Ben-Gurion University is the straight-line distance from that point, in kilometres, rounded to 0.1. The map is
  Leaflet with OpenStreetMap tiles and shows the listings that pass the current filters. Leads that arrived while
  the geocoder was unreachable are retried when the page is opened. Code: `lib/geo/geocode.ts`,
  `components/discover/listing-map.tsx`.

Code: `lib/listings/intake.ts`, `lib/listings/view.ts`, `components/discover/listing-search.tsx`, `app/api/integrations/listings/intake/route.ts`, `components/crm/leads-inbox.tsx`;
tests in `tests/listings.test.ts`.
