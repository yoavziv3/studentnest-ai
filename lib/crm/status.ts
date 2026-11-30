import { z } from "zod";

/** The single validated status enum for a user-apartment candidate. */
export const CANDIDATE_STATUSES = [
  "NEEDS_CONTACT",
  "SAVED",
  "CONTACTED",
  "WAITING_RESPONSE",
  "VIEWING_PROPOSED",
  "VIEWING_CONFIRMED",
  "NEGOTIATING",
  "CONTRACT_RECEIVED",
  "SIGNED",
  "REJECTED",
  "UNAVAILABLE",
] as const;

export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];
export const CandidateStatusSchema = z.enum(CANDIDATE_STATUSES);

export const STATUS_LABELS_HE: Record<CandidateStatus, string> = {
  NEEDS_CONTACT: "לפני קשר ראשון",
  SAVED: "נשמר",
  CONTACTED: "נוצר קשר",
  WAITING_RESPONSE: "ממתין לתשובה",
  VIEWING_PROPOSED: "הוצע סיור",
  VIEWING_CONFIRMED: "סיור מאושר",
  NEGOTIATING: "במשא ומתן",
  CONTRACT_RECEIVED: "התקבל חוזה",
  SIGNED: "נחתם",
  REJECTED: "נדחה",
  UNAVAILABLE: "לא זמין",
};

export const STATUS_DESCRIPTIONS_HE: Record<CandidateStatus, string> = {
  NEEDS_CONTACT: "טרם יצרתם קשר ואין עדיין טלפון אמיתי של בעל הדירה",
  SAVED: "יש טלפון של בעל הדירה, טרם נוצר קשר",
  CONTACTED: "שלחתם הודעה לבעל הדירה",
  WAITING_RESPONSE: "פניתם ולא התקבלה תשובה",
  VIEWING_PROPOSED: "הוצע מועד לסיור, טרם אושר",
  VIEWING_CONFIRMED: "מועד הסיור אושר על ידי שני הצדדים",
  NEGOTIATING: "דנים במחיר ובתנאים",
  CONTRACT_RECEIVED: "התקבל חוזה לבדיקה",
  SIGNED: "החוזה נחתם",
  REJECTED: "החלטתם לוותר",
  UNAVAILABLE: "הדירה כבר לא זמינה",
};

/** Board columns (active pipeline). Terminal statuses are grouped in a separate rail. */
export const BOARD_COLUMNS: CandidateStatus[] = [
  "NEEDS_CONTACT",
  "SAVED",
  "CONTACTED",
  "WAITING_RESPONSE",
  "VIEWING_PROPOSED",
  "VIEWING_CONFIRMED",
  "NEGOTIATING",
  "CONTRACT_RECEIVED",
];
export const TERMINAL_STATUSES: CandidateStatus[] = ["SIGNED", "REJECTED", "UNAVAILABLE"];

/** Statuses whose automatic application is "high impact" and always requires human approval. */
export const HIGH_IMPACT_STATUSES: CandidateStatus[] = [
  "VIEWING_CONFIRMED",
  "SIGNED",
  "REJECTED",
  "UNAVAILABLE",
  "CONTRACT_RECEIVED",
];

const ORDER: Record<CandidateStatus, number> = Object.fromEntries(
  CANDIDATE_STATUSES.map((s, i) => [s, i]),
) as Record<CandidateStatus, number>;

/**
 * Deterministic transition rule used for AI *suggestions* (manual edits are always allowed and logged).
 * - Moving to a terminal status is allowed from anywhere.
 * - Moving backwards in the pipeline is not auto-applied (needs review).
 */
export function isForwardTransition(from: CandidateStatus, to: CandidateStatus): boolean {
  if (from === to) return false;
  if (TERMINAL_STATUSES.includes(to)) return true;
  if (TERMINAL_STATUSES.includes(from)) return false;
  return ORDER[to] > ORDER[from];
}

/**
 * Where a newly added apartment starts. Without a real phone number the conversation cannot be found, so the card
 * waits in NEEDS_CONTACT until the student makes first contact and enters the number.
 */
export function initialStatus(phoneE164: string | null | undefined): CandidateStatus {
  return phoneE164 ? "SAVED" : "NEEDS_CONTACT";
}

/** Stages in which a viewing is on the table. */
export const VIEWING_STATUSES: CandidateStatus[] = ["VIEWING_PROPOSED", "VIEWING_CONFIRMED"];
/** Stages that come before any viewing: a card here cannot carry a viewing time. */
export const PRE_VIEWING_STATUSES: CandidateStatus[] = ["NEEDS_CONTACT", "SAVED", "CONTACTED", "WAITING_RESPONSE"];

/** Statuses that mean "nothing has been sent to the landlord yet". */
export const PRE_CONTACT_STATUSES: CandidateStatus[] = ["NEEDS_CONTACT", "SAVED"];

export function isValidStatus(s: string): s is CandidateStatus {
  return (CANDIDATE_STATUSES as readonly string[]).includes(s);
}

export const STATUS_TONES: Record<CandidateStatus, string> = {
  NEEDS_CONTACT: "bg-stone-100 text-stone-700",
  SAVED: "bg-sage-100 text-forest-800",
  CONTACTED: "bg-sky-100 text-sky-900",
  WAITING_RESPONSE: "bg-amber-50 text-amber-900",
  VIEWING_PROPOSED: "bg-amber-100 text-amber-900",
  VIEWING_CONFIRMED: "bg-emerald-100 text-emerald-900",
  NEGOTIATING: "bg-violet-50 text-violet-900",
  CONTRACT_RECEIVED: "bg-violet-100 text-violet-900",
  SIGNED: "bg-forest-700 text-white",
  REJECTED: "bg-stone-200 text-stone-700",
  UNAVAILABLE: "bg-stone-200 text-stone-700",
};
