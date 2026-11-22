import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Normalize a phone number to E.164 (default region IL). Returns null when not parseable. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const p = parsePhoneNumberFromString(raw.trim(), "IL");
  return p && p.isValid() ? p.number : null;
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const e = raw.trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
}
