import { z } from "zod";

/** The single validated status enum for a user-apartment candidate. */
export const CANDIDATE_STATUSES = [
  "SAVED",
  "CONTACT_PLANNED",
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
  SAVED: "נשמר",
  CONTACT_PLANNED: "מתוכננת פנייה",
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
  SAVED: "דירות שנשמרו וממתינות לפנייה",
  CONTACT_PLANNED: "תכננתם לפנות לבעל הדירה",
  CONTACTED: "נשלחה פנייה ראשונה",
  WAITING_RESPONSE: "ממתינים לתשובה מבעל הדירה",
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
  "SAVED",
  "CONTACT_PLANNED",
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

export function isValidStatus(s: string): s is CandidateStatus {
  return (CANDIDATE_STATUSES as readonly string[]).includes(s);
}

export const STATUS_TONES: Record<CandidateStatus, string> = {
  SAVED: "bg-sage-100 text-forest-800",
  CONTACT_PLANNED: "bg-sky-50 text-sky-900",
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
