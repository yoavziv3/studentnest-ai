# Run evidence — run-1-viewing-proposal

- **Date:** 2026-11-22T12:23:24.488Z (UTC; display timezone Asia/Jerusalem)
- **Input file:** `fixtures/whatsapp/run-1-viewing-proposal.json` — Run 1 — landlord proposes a viewing time (should become VIEWING_PROPOSED, not confirmed)
- **AI mode:** **MOCK** (recorded fixtures, no model call)
- **Ingestion run id:** cmwrt5npi0033u08gjoaf6r3g
- **Counts:** input 2, processed 0, skipped (duplicates) 2, failures 0
- **Duration:** 0 ms

## Input messages
- `wa-msg-1001` (outbound, 2026-11-20T09:12:00+02:00) **אני:** היי דנה, ראיתי את המודעה לדירה ברחוב רגר 12. היא עדיין זמינה? אשמח לבוא לראות.
- `wa-msg-1002` (inbound, 2026-11-20T10:03:00+02:00) **דנה לוי:** היי! כן, הדירה עדיין זמינה. אפשר לבוא לסיור ביום שלישי הקרוב ב-17:00? השכירות 3,200 ש״ח ויש פיקדון של חודש.

## Structured outputs (validated against ExtractionSchema)
_No inbound messages were analyzed (duplicates or outbound only)._

## CRM differences (before → after)
_No CRM fields changed (expected for duplicate re-runs and unlinked conversations)._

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
- 2026-11-22T12:23:24.455Z [system/message] cand-003: התקבלה הודעה (whatsapp) מ-מיכל אברהם
- 2026-11-22T12:23:24.456Z [ai/analysis] cand-003: מיכל הודיעה שהדירה בפלמ״ח 7 כבר הושכרה אתמול ואינה זמינה עוד.
- 2026-11-22T12:23:24.457Z [ai/proposal] cand-003: הצעת AI ממתינה לאישור: שינוי סטטוס ל״לא זמין״
- 2026-11-22T12:23:24.458Z [ai/task] cand-003: נוספה משימה: לסמן את הדירה כלא זמינה ולהסיר ממעקב
- 2026-11-22T12:23:24.465Z [system/message] cand-001: נשלחה הודעה (whatsapp) מ-אני
- 2026-11-22T12:23:24.469Z [system/message] cand-001: התקבלה הודעה (whatsapp) מ-דנה לוי
- 2026-11-22T12:23:24.471Z [ai/analysis] cand-001: דנה אישרה סופית את הסיור ביום שלישי 24.11 בשעה 17:00 ברגר 12 וביקשה להתקשר בהגעה.
- 2026-11-22T12:23:24.471Z [ai/proposal] cand-001: הצעת AI ממתינה לאישור: שינוי סטטוס ל״סיור מאושר״
- 2026-11-22T12:23:24.473Z [ai/task] cand-001: נוספה משימה: להתקשר לדנה בהגעה לסיור
- 2026-11-22T12:23:24.473Z [ai/task] cand-001: נוספה משימה: להכין שאלות לסיור (חשבונות, ועד בית, מצב הדירה)
- 2026-11-22T12:23:24.480Z [system/message] cand-002: התקבלה הודעה (email) מ-יוסי כהן <yossi.cohen@example.com>
- 2026-11-22T12:23:24.481Z [ai/analysis] cand-002: יוסי שלח טיוטת חוזה לדירה בבן גוריון 105: שכר דירה 3,400 ש״ח, פיקדון של חודשיים, ועד בית 150 ש״ח לחודש וארנונה על השוכר. הוא מבקש תשובה עד יום חמישי.
- 2026-11-22T12:23:24.482Z [ai/proposal] cand-002: הצעת AI ממתינה לאישור: שינוי סטטוס ל״התקבל חוזה״
- 2026-11-22T12:23:24.483Z [ai/task] cand-002: נוספה משימה: לעבור על טיוטת החוזה
- 2026-11-22T12:23:24.483Z [ai/task] cand-002: נוספה משימה: לבדוק את התשלומים הנוספים (ועד בית וארנונה)

## Errors
none

## Pipeline log
- 2026-11-22T12:23:24.486Z **start** provider=mock_whatsapp mode=mock trigger=demo allowlisted=3
- 2026-11-22T12:23:24.486Z **fetch** received 2 messages; health=demo (MOCK — 1 קובצי דוגמה)
- 2026-11-22T12:23:24.486Z **dedupe** skipped duplicate wa-msg-1001
- 2026-11-22T12:23:24.486Z **dedupe** skipped duplicate wa-msg-1002
- 2026-11-22T12:23:24.487Z **end** output=0 skipped=2 failures=0 latency=0ms
