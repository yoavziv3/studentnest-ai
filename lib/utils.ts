import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatInTimeZone } from "date-fns-tz";
import { he } from "date-fns/locale";

export const APP_TZ = process.env.APP_TIMEZONE || "Asia/Jerusalem";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a UTC Date for display in Israel time. */
export function fmtDate(d: Date | string | null | undefined, pattern = "d בMMM yyyy, HH:mm"): string {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return "";
  return formatInTimeZone(date, APP_TZ, pattern, { locale: he });
}

export function fmtTime(d: Date | string | null | undefined): string {
  return fmtDate(d, "HH:mm");
}

export function fmtShortDate(d: Date | string | null | undefined): string {
  return fmtDate(d, "EEE d.M");
}

export function fmtMoney(n: number | null | undefined): string {
  if (n == null) return "—";
  return `₪${n.toLocaleString("he-IL")}`;
}

/** Length of a run in words: 57801 -> "58 שניות". */
export function durationHe(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 1) return "פחות משנייה";
  if (s === 1) return "שנייה";
  return `${s} שניות`;
}

/** Calendar day in Israel, as a day number, so two dates can be subtracted. */
const dayNumber = (d: Date) => Math.round(Date.parse(`${fmtDate(d, "yyyy-MM-dd")}T00:00:00Z`) / 86_400_000);

export function relativeHe(d: Date | string, now: Date = new Date()): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const m = Math.round((now.getTime() - date.getTime()) / 60000);
  if (m < 1) return "עכשיו";
  if (m === 1) return "לפני דקה";
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h === 1) return "לפני שעה";
  if (h === 2) return "לפני שעתיים";
  // From a day on, count calendar days in Israel: "yesterday" is a date, not a number of hours.
  const days = dayNumber(now) - dayNumber(date);
  if (h < 24 || days < 1) return `לפני ${h} שע׳`;
  if (days === 1) return "אתמול";
  if (days === 2) return "לפני יומיים";
  if (days < 7) return `לפני ${days} ימים`;
  return fmtDate(date, "d.M.yyyy");
}

/** Replace machine timestamps inside a sentence (2026-12-03T18:00:00+02:00) with a readable Israel time. */
export function readableDates(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?/g, (iso, offset?: string) => {
    // Without an offset the time is already Israel wall time, so it is only rearranged, never shifted.
    const [y, mo, d, hm] = [iso.slice(0, 4), iso.slice(5, 7), iso.slice(8, 10), iso.slice(11, 16)];
    if (!offset) return `${Number(d)}.${Number(mo)}.${y} בשעה ${hm}`;
    return fmtDate(iso, "d.M.yyyy בשעה HH:mm") || iso;
  });
}
