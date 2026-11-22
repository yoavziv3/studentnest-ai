# Run evidence — run-1-viewing-proposal

- **Date:** 2026-11-22T15:16:15.190Z (UTC; display timezone Asia/Jerusalem)
- **Input file:** `fixtures/whatsapp/run-1-viewing-proposal.json` — Run 1 — landlord proposes a viewing time (should become VIEWING_PROPOSED, not confirmed)
- **AI mode:** **MOCK** (recorded fixtures, no model call)
- **Ingestion run id:** cmwrzbxsk002xu0eeow51sfjb
- **Counts:** input 2, processed 0, skipped (duplicates) 2, failures 0
- **Duration:** 1 ms

## Input messages
- `wa-msg-1001` (outbound, 2026-11-20T09:12:00+02:00) **אני:** היי דנה, ראיתי את המודעה לדירה ברחוב רגר 12. היא עדיין זמינה? אשמח לבוא לראות.
- `wa-msg-1002` (inbound, 2026-11-20T10:03:00+02:00) **דנה לוי:** היי! כן, הדירה עדיין זמינה. אפשר לבוא לסיור ביום שלישי הקרוב ב-17:00? השכירות 3,200 ש״ח ויש פיקדון של חודש.

## Structured outputs (validated against ExtractionSchema)
_No inbound messages were analyzed (duplicates or outbound only)._

## CRM differences (before → after)
_No CRM fields changed (expected for duplicate re-runs and unlinked conversations)._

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
- 2026-11-22T15:16:15.181Z [system/message] cand-002: התקבלה הודעה (email) מ-יוסי כהן <yossi.cohen@example.com>
- 2026-11-22T15:16:15.183Z [ai/analysis] cand-002: יוסי שלח טיוטת חוזה לדירה בבן גוריון 105: שכר דירה 3,400 ש״ח, פיקדון של חודשיים, ועד בית 150 ש״ח לחודש וארנונה על השוכר. הוא מבקש תשובה עד יום חמישי.
- 2026-11-22T15:16:15.184Z [ai/status_change] cand-002: הסטטוס שונה מ״במשא ומתן״ ל״התקבל חוזה״
- 2026-11-22T15:16:15.185Z [ai/task] cand-002: נוספה משימה: לעבור על טיוטת החוזה
- 2026-11-22T15:16:15.185Z [ai/task] cand-002: נוספה משימה: לבדוק את התשלומים הנוספים (ועד בית וארנונה)

## Errors
none

## Pipeline log
- 2026-11-22T15:16:15.188Z **start** provider=mock_whatsapp mode=mock trigger=demo allowlisted=3
- 2026-11-22T15:16:15.188Z **fetch** received 2 messages; health=demo (MOCK — 1 קובצי דוגמה)
- 2026-11-22T15:16:15.189Z **dedupe** skipped duplicate wa-msg-1001
- 2026-11-22T15:16:15.189Z **dedupe** skipped duplicate wa-msg-1002
- 2026-11-22T15:16:15.189Z **end** output=0 skipped=2 failures=0 latency=1ms
