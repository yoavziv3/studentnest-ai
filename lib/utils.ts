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

export function relativeHe(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const diff = Date.now() - date.getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return "עכשיו";
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 24) return `לפני ${h} שע׳`;
  const dd = Math.round(h / 24);
  if (dd < 7) return `לפני ${dd} ימים`;
  return fmtDate(date, "d.M.yyyy");
}
