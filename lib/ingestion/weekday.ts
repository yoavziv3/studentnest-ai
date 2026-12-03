import { formatInTimeZone } from "date-fns-tz";

/** The timezone every message time is read in. */
export const MESSAGE_TZ = "Asia/Jerusalem";
export const HE_WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"] as const;
const LETTER_DAYS = "אבגדהו";

/** Weekday (0 = Sunday) of an instant, as seen in Israel. */
export function weekdayInIsrael(d: Date): number {
  return Number(formatInTimeZone(d, MESSAGE_TZ, "i")) % 7; // ISO: 1 = Monday … 7 = Sunday
}

/** Weekdays a Hebrew text names explicitly ("ביום חמישי", "יום ה׳", "בשבת"), 0 = Sunday. */
export function mentionedWeekdays(text: string): number[] {
  const found = new Set<number>();
  for (const m of text.matchAll(/(?:יום|ימי)\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)(?![א-ת])/g)) found.add(HE_WEEKDAYS.indexOf(m[1] as (typeof HE_WEEKDAYS)[number]));
  for (const m of text.matchAll(/יום\s+([א-ו])['׳](?![א-ת])/g)) found.add(LETTER_DAYS.indexOf(m[1]));
  if (/(?<![א-ת])[בל]?שבת(?![א-ת])/.test(text)) found.add(6);
  return [...found];
}

/**
 * True when the text names a weekday and the given time falls on a different one. A model that turns
 * "ביום חמישי" into a date can land on the wrong day; such a time must not be recorded without the student's approval.
 */
export function weekdayConflict(text: string, iso: string): boolean {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  const named = mentionedWeekdays(text);
  return named.length > 0 && !named.includes(weekdayInIsrael(new Date(t)));
}

/** "2026-12-03 15:06 (+02:00), יום חמישי": the sending time the way the people in the chat see it. */
export function localStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${formatInTimeZone(d, MESSAGE_TZ, "yyyy-MM-dd HH:mm (xxx)")}, יום ${HE_WEEKDAYS[weekdayInIsrael(d)]}`;
}

/** The sending day and the days after it, one "weekday = date" line each, so a weekday name is looked up and never calculated. */
export function dayCalendar(iso: string, days = 14): string[] {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return [];
  const [y, m, day] = formatInTimeZone(d, MESSAGE_TZ, "yyyy-MM-dd").split("-").map(Number);
  return Array.from({ length: days }, (_, i) => {
    const x = new Date(Date.UTC(y, m - 1, day + i, 12));
    return `יום ${HE_WEEKDAYS[x.getUTCDay()]} = ${x.toISOString().slice(0, 10)}${i === 0 ? " (the day the message was sent)" : ""}`;
  });
}
