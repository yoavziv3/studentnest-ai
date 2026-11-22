# Run evidence — run-1-viewing-proposal

- **Date:** 2026-11-22T12:23:24.452Z (UTC; display timezone Asia/Jerusalem)
- **Input file:** `fixtures/whatsapp/run-1-viewing-proposal.json` — Run 1 — landlord proposes a viewing time (should become VIEWING_PROPOSED, not confirmed)
- **AI mode:** **MOCK** (recorded fixtures, no model call)
- **Ingestion run id:** cmwrt5no60001u08gnue6zbz1
- **Counts:** input 2, processed 2, skipped (duplicates) 0, failures 0
- **Duration:** 13 ms

## Input messages
- `wa-msg-1001` (outbound, 2026-11-20T09:12:00+02:00) **אני:** היי דנה, ראיתי את המודעה לדירה ברחוב רגר 12. היא עדיין זמינה? אשמח לבוא לראות.
- `wa-msg-1002` (inbound, 2026-11-20T10:03:00+02:00) **דנה לוי:** היי! כן, הדירה עדיין זמינה. אפשר לבוא לסיור ביום שלישי הקרוב ב-17:00? השכירות 3,200 ש״ח ויש פיקדון של חודש.

## Structured outputs (validated against ExtractionSchema)
### wa-msg-1002 — MOCK, 1 ms, validated=true
```json
{
  "summary_he": "דנה אישרה שהדירה ברגר 12 עדיין זמינה והציעה סיור ביום שלישי ב-17:00. היא ציינה שכר דירה של 3,200 ש״ח ופיקדון של חודש.",
  "detected_intent": "VIEWING_PROPOSAL",
  "proposed_status": "VIEWING_PROPOSED",
  "facts": [
    {
      "field": "availability",
      "value": "available",
      "evidence_quote": "כן, הדירה עדיין זמינה"
    },
    {
      "field": "viewing_time",
      "value": "2026-11-24T17:00:00+02:00",
      "evidence_quote": "אפשר לבוא לסיור ביום שלישי הקרוב ב-17:00?"
    },
    {
      "field": "monthly_rent",
      "value": "3200",
      "evidence_quote": "השכירות 3,200 ש״ח"
    },
    {
      "field": "deposit",
      "value": "חודש אחד",
      "evidence_quote": "יש פיקדון של חודש"
    }
  ],
  "next_actions": [
    {
      "title_he": "לאשר לדנה את מועד הסיור (יום שלישי 17:00)",
      "due_at": "2026-11-23T12:00:00+02:00"
    }
  ],
  "confidence": 0.9,
  "needs_human_review": false,
  "review_reason_he": null,
  "candidate_id": "cand-001",
  "source": "whatsapp",
  "message_external_id": "wa-msg-1002"
}
```
Proposals: status → auto_applied (confidence 0.9)

## CRM differences (before → after)
- **cand-001** (רחוב רגר 12): נוצר קשר → הוצע סיור; viewingAt — → 2026-11-24T15:00:00.000Z (confirmed=false); tasks 0 → 1; pending proposals 0 → 0

## Audit events written during this run
- 2026-11-22T12:23:24.162Z [user/candidate] cand-001: הדירה נוספה למעקב
- 2026-11-22T12:23:24.164Z [user/candidate] cand-002: הדירה נוספה למעקב
- 2026-11-22T12:23:24.166Z [user/candidate] cand-003: הדירה נוספה למעקב
- 2026-11-22T12:23:24.168Z [user/candidate] cand-004: הדירה נוספה למעקב
- 2026-11-22T12:23:24.170Z [user/candidate] cand-005: הדירה נוספה למעקב
- 2026-11-22T12:23:24.442Z [system/message] cand-001: נשלחה הודעה (whatsapp) מ-אני
- 2026-11-22T12:23:24.444Z [system/message] cand-001: התקבלה הודעה (whatsapp) מ-דנה לוי
- 2026-11-22T12:23:24.447Z [ai/analysis] cand-001: דנה אישרה שהדירה ברגר 12 עדיין זמינה והציעה סיור ביום שלישי ב-17:00. היא ציינה שכר דירה של 3,200 ש״ח ופיקדון של חודש.
- 2026-11-22T12:23:24.448Z [ai/status_change] cand-001: הסטטוס שונה מ״נוצר קשר״ ל״הוצע סיור״
- 2026-11-22T12:23:24.449Z [ai/field_change] cand-001: נרשם מועד סיור מוצע (טרם אושר): 2026-11-24T17:00:00+02:00
- 2026-11-22T12:23:24.450Z [ai/task] cand-001: נוספה משימה: לאשר לדנה את מועד הסיור (יום שלישי 17:00)

## Errors
none

## Pipeline log
- 2026-11-22T12:23:24.438Z **start** provider=mock_whatsapp mode=mock trigger=demo allowlisted=3
- 2026-11-22T12:23:24.439Z **fetch** received 2 messages; health=demo (MOCK — 1 קובצי דוגמה)
- 2026-11-22T12:23:24.441Z **link** conversation wa-chat-dana-levi -> cand-001 (matched contact +972505550001)
- 2026-11-22T12:23:24.442Z **store** stored outbound wa-msg-1001 (not analyzed)
- 2026-11-22T12:23:24.446Z **analyze** mode=mock model=MOCK-recorded-fixture validated=true latency=1ms
- 2026-11-22T12:23:24.448Z **auto-apply** status CONTACTED -> VIEWING_PROPOSED
- 2026-11-22T12:23:24.449Z **auto-apply** viewing_time=2026-11-24T17:00:00+02:00 (proposed, unconfirmed)
- 2026-11-22T12:23:24.450Z **task** created: לאשר לדנה את מועד הסיור (יום שלישי 17:00)
- 2026-11-22T12:23:24.450Z **end** output=2 skipped=0 failures=0 latency=13ms
