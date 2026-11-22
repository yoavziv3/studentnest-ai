# Run evidence — run-3-ambiguous-and-confirmation

- **Date:** 2026-11-22T15:16:15.178Z (UTC; display timezone Asia/Jerusalem)
- **Input file:** `fixtures/whatsapp/run-3-ambiguous-and-confirmation.json` — Run 3 — (a) message from an unknown number that is NOT allowlisted and matches no contact; (b) explicit confirmation from Dana after the student accepted
- **AI mode:** **MOCK** (recorded fixtures, no model call)
- **Ingestion run id:** cmwrzbxrz001bu0eerjm3zg63
- **Counts:** input 3, processed 3, skipped (duplicates) 0, failures 0
- **Duration:** 9 ms

## Input messages
- `wa-msg-3001` (inbound, 2026-11-22T08:15:00+02:00) **+972599990009:** היי, לגבי הדירה — אפשר לבוא מחר בערב? תגיד לי שעה.
- `wa-msg-3101` (outbound, 2026-11-22T09:00:00+02:00) **אני:** מעולה, יום שלישי ב-17:00 מתאים לי. נתראה שם!
- `wa-msg-3102` (inbound, 2026-11-22T09:06:00+02:00) **דנה לוי:** סגרנו, יום שלישי 24.11 ב-17:00 ברגר 12. תתקשר כשאתה למטה.

## Structured outputs (validated against ExtractionSchema)
### wa-msg-3001 — MOCK, 0 ms, validated=true
```json
{
  "summary_he": "שולח לא מזוהה שואל אם אפשר להגיע מחר בערב ומבקש שעה. לא ברור לאיזו דירה ההודעה מתייחסת.",
  "detected_intent": "VIEWING_PROPOSAL",
  "proposed_status": null,
  "facts": [
    {
      "field": "viewing_time",
      "value": "מחר בערב (ללא שעה)",
      "evidence_quote": "אפשר לבוא מחר בערב? תגיד לי שעה"
    }
  ],
  "next_actions": [
    {
      "title_he": "לזהות את השולח ולשייך את השיחה לדירה הנכונה",
      "due_at": null
    }
  ],
  "confidence": 0.4,
  "needs_human_review": true,
  "review_reason_he": "השיחה לא משויכת לאף דירה במעקב והשולח אינו מזוהה.",
  "candidate_id": null,
  "source": "whatsapp",
  "message_external_id": "wa-msg-3001"
}
```
Proposals: none

### wa-msg-3102 — MOCK, 0 ms, validated=true
```json
{
  "summary_he": "דנה אישרה סופית את הסיור ביום שלישי 24.11 בשעה 17:00 ברגר 12 וביקשה להתקשר בהגעה.",
  "detected_intent": "VIEWING_CONFIRMATION",
  "proposed_status": "VIEWING_CONFIRMED",
  "facts": [
    {
      "field": "viewing_time",
      "value": "2026-11-24T17:00:00+02:00",
      "evidence_quote": "סגרנו, יום שלישי 24.11 ב-17:00 ברגר 12"
    }
  ],
  "next_actions": [
    {
      "title_he": "להתקשר לדנה בהגעה לסיור",
      "due_at": "2026-11-24T16:50:00+02:00"
    },
    {
      "title_he": "להכין שאלות לסיור (חשבונות, ועד בית, מצב הדירה)",
      "due_at": "2026-11-24T12:00:00+02:00"
    }
  ],
  "confidence": 0.93,
  "needs_human_review": false,
  "review_reason_he": null,
  "candidate_id": "cand-001",
  "source": "whatsapp",
  "message_external_id": "wa-msg-3102"
}
```
Proposals: status → auto_applied (confidence 0.93)

## CRM differences (before → after)
- **cand-001** (רחוב רגר 12): הוצע סיור → סיור מאושר; viewingAt 2026-11-24T15:00:00.000Z → 2026-11-24T15:00:00.000Z (confirmed=true); tasks 1 → 3; pending proposals 0 → 0

## Audit events written during this run
- 2026-11-22T15:16:14.725Z [user/candidate] cand-001: הדירה נוספה למעקב
- 2026-11-22T15:16:14.727Z [user/candidate] cand-002: הדירה נוספה למעקב
- 2026-11-22T15:16:14.729Z [user/candidate] cand-003: הדירה נוספה למעקב
- 2026-11-22T15:16:14.731Z [user/candidate] cand-004: הדירה נוספה למעקב
- 2026-11-22T15:16:14.733Z [user/candidate] cand-005: הדירה נוספה למעקב
- 2026-11-22T15:16:15.145Z [system/message] cand-001: נשלחה הודעה (whatsapp) מ-אני
- 2026-11-22T15:16:15.146Z [system/message] cand-001: התקבלה הודעה (whatsapp) מ-דנה לוי
- 2026-11-22T15:16:15.149Z [ai/analysis] cand-001: דנה אישרה שהדירה ברגר 12 עדיין זמינה והציעה סיור ביום שלישי ב-17:00. היא ציינה שכר דירה של 3,200 ש״ח ופיקדון של חודש.
- 2026-11-22T15:16:15.150Z [ai/status_change] cand-001: הסטטוס שונה מ״נוצר קשר״ ל״הוצע סיור״
- 2026-11-22T15:16:15.152Z [ai/field_change] cand-001: נרשם מועד סיור מוצע (טרם אושר): 2026-11-24T17:00:00+02:00
- 2026-11-22T15:16:15.153Z [ai/task] cand-001: נוספה משימה: לאשר לדנה את מועד הסיור (יום שלישי 17:00)
- 2026-11-22T15:16:15.159Z [system/message] cand-003: התקבלה הודעה (whatsapp) מ-מיכל אברהם
- 2026-11-22T15:16:15.161Z [ai/analysis] cand-003: מיכל הודיעה שהדירה בפלמ״ח 7 כבר הושכרה אתמול ואינה זמינה עוד.
- 2026-11-22T15:16:15.163Z [ai/status_change] cand-003: הסטטוס שונה מ״ממתין לתשובה״ ל״לא זמין״
- 2026-11-22T15:16:15.164Z [ai/task] cand-003: נוספה משימה: לסמן את הדירה כלא זמינה ולהסיר ממעקב
- 2026-11-22T15:16:15.171Z [system/message] cand-001: נשלחה הודעה (whatsapp) מ-אני
- 2026-11-22T15:16:15.172Z [system/message] cand-001: התקבלה הודעה (whatsapp) מ-דנה לוי
- 2026-11-22T15:16:15.173Z [ai/analysis] cand-001: דנה אישרה סופית את הסיור ביום שלישי 24.11 בשעה 17:00 ברגר 12 וביקשה להתקשר בהגעה.
- 2026-11-22T15:16:15.174Z [ai/status_change] cand-001: הסטטוס שונה מ״הוצע סיור״ ל״סיור מאושר״
- 2026-11-22T15:16:15.176Z [ai/task] cand-001: נוספה משימה: להתקשר לדנה בהגעה לסיור
- 2026-11-22T15:16:15.176Z [ai/task] cand-001: נוספה משימה: להכין שאלות לסיור (חשבונות, ועד בית, מצב הדירה)

## Errors
none

## Pipeline log
- 2026-11-22T15:16:15.167Z **start** provider=mock_whatsapp mode=mock trigger=demo allowlisted=3
- 2026-11-22T15:16:15.167Z **fetch** received 3 messages; health=demo (MOCK — 1 קובצי דוגמה)
- 2026-11-22T15:16:15.169Z **link** conversation wa-chat-unknown-0599 -> UNLINKED (no contact matches +972599990009)
- 2026-11-22T15:16:15.170Z **analyze** mode=mock model=MOCK-recorded-fixture validated=true latency=0ms
- 2026-11-22T15:16:15.170Z **rules** no candidate linked -> no CRM changes, review required
- 2026-11-22T15:16:15.171Z **store** stored outbound wa-msg-3101 (not analyzed)
- 2026-11-22T15:16:15.173Z **analyze** mode=mock model=MOCK-recorded-fixture validated=true latency=0ms
- 2026-11-22T15:16:15.175Z **auto-apply** status VIEWING_PROPOSED -> VIEWING_CONFIRMED
- 2026-11-22T15:16:15.175Z **task** created: להתקשר לדנה בהגעה לסיור
- 2026-11-22T15:16:15.176Z **task** created: להכין שאלות לסיור (חשבונות, ועד בית, מצב הדירה)
- 2026-11-22T15:16:15.177Z **end** output=3 skipped=0 failures=0 latency=9ms
