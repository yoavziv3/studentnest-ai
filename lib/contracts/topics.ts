/**
 * Process 4 (lease contract analysis): the fixed parts of the process, taken from its instruction file.
 * The fifteen topics, the conditions each attention level stands for, and the rule that picks one level
 * when several conditions hold. The model reports which conditions it sees; the level is set in code.
 */

export const TOPICS = [
  { key: "rent_amount", he: "גובה שכר הדירה" },
  { key: "lease_period", he: "תקופת השכירות" },
  { key: "payment_terms", he: "מועדי ואמצעי תשלום" },
  { key: "extra_payments", he: "תשלומים נוספים וחשבונות" },
  { key: "deposit_guarantees", he: "פיקדון וערבויות" },
  { key: "repairs", he: "אחריות לתיקונים ותחזוקה" },
  { key: "early_exit", he: "תנאי יציאה מוקדמת" },
  { key: "replacement_tenant", he: "אפשרות להכנסת שוכר חלופי" },
  { key: "penalties", he: "קנסות ופיצויים" },
  { key: "extension", he: "תנאי הארכת החוזה" },
  { key: "termination", he: "תנאי ביטול החוזה" },
  { key: "rent_increase", he: "העלאת שכר הדירה" },
  { key: "obligations", he: "התחייבויות השוכר והמשכיר" },
  { key: "landlord_entry", he: "זכות המשכיר להיכנס לדירה" },
  { key: "return_condition", he: "תנאי החזרת הדירה בסיום השכירות" },
] as const;

export type TopicKey = (typeof TOPICS)[number]["key"];
export const TOPIC_KEYS = TOPICS.map((t) => t.key) as [TopicKey, ...TopicKey[]];
export const TOPIC_HE = Object.fromEntries(TOPICS.map((t) => [t.key, t.he])) as Record<TopicKey, string>;

export type Level = "low" | "medium" | "high";
export const LEVELS: Level[] = ["low", "medium", "high"];
export const LEVEL_HE: Record<Level, string> = { low: "נמוכה", medium: "בינונית", high: "גבוהה" };
/** Colours of the three levels in the DOCX report: green, orange, red. */
export const LEVEL_COLOR: Record<Level, { fill: string; text: string }> = {
  low: { fill: "C6EFCE", text: "0B5D1E" },
  medium: { fill: "FFD9A0", text: "8A4B00" },
  high: { fill: "FFC7CE", text: "9C0006" },
};

/** The conditions of section 6 of the instructions, one key per condition. */
export const SIGNALS = {
  clear_no_limit: { level: "low", he: "המידע מופיע בצורה ברורה ולא זוהתה מגבלה משמעותית" },
  minor_clarification: { level: "low", he: "נדרשת הבהרה מינורית נוספת" },
  missing: { level: "medium", he: "המידע חסר" },
  unclear: { level: "medium", he: "המידע אינו ברור" },
  significant_payment: { level: "high", he: "התחייבות כספית משמעותית" },
  exit_restriction: { level: "high", he: "מגבלה על יציאה מהחוזה" },
  penalty: { level: "high", he: "קנס" },
  contradiction: { level: "high", he: "סתירה" },
  burdensome_term: { level: "high", he: "תנאי העלול להכביד על השוכר" },
} as const satisfies Record<string, { level: Level; he: string }>;

export type Signal = keyof typeof SIGNALS;
export const SIGNAL_KEYS = Object.keys(SIGNALS) as [Signal, ...Signal[]];

/**
 * The precedence rule, as the instruction file states it: "אם מתקיימים תנאים מכמה רמות, יש לבחור ברמה
 * הנמוכה ביותר". To take the highest level instead, change this one value to "highest".
 */
export const PRECEDENCE: "lowest" | "highest" = "lowest";

export function levelOf(signals: readonly Signal[], precedence: "lowest" | "highest" = PRECEDENCE): Level {
  const ranks = signals.map((s) => LEVELS.indexOf(SIGNALS[s].level));
  if (ranks.length === 0) return "medium"; // nothing was reported about the topic: it is unclear
  return LEVELS[precedence === "lowest" ? Math.min(...ranks) : Math.max(...ranks)];
}

/** Main facts of the lease, shown above the table. */
export const DETAILS = [
  { key: "property_address", he: "כתובת הדירה" },
  { key: "monthly_rent", he: "שכר דירה חודשי" },
  { key: "lease_start", he: "תחילת השכירות" },
  { key: "lease_end", he: "סיום השכירות" },
  { key: "lease_length", he: "משך השכירות" },
  { key: "payment_day", he: "מועד התשלום" },
  { key: "payment_method", he: "אמצעי התשלום" },
  { key: "deposit", he: "פיקדון" },
  { key: "guarantees", he: "ערבויות וביטחונות" },
  { key: "extension_option", he: "אפשרות הארכה" },
] as const;

export type DetailKey = (typeof DETAILS)[number]["key"];
export const DETAIL_KEYS = DETAILS.map((d) => d.key) as [DetailKey, ...DetailKey[]];
export const DETAIL_HE = Object.fromEntries(DETAILS.map((d) => [d.key, d.he])) as Record<DetailKey, string>;

export const NOT_FOUND_HE = "לא נמצא בחוזה";
export const UNVERIFIABLE_HE = "לא ניתן לאימות";
export const NO_QUESTION_HE = "לא נדרשת שאלה";
export const DISCLAIMER_HE = "הדוח ממתין לבדיקה אנושית ואינו מהווה ייעוץ משפטי או תחליף לייעוץ משפטי.";

/** Why something could not be verified. A future date is not among the reasons, on purpose. */
export const UNVERIFIABLE_REASONS = {
  illegible_text: "הטקסט אינו קריא",
  missing_page: "חסר עמוד",
  missing_attachment: "הסעיף מפנה לנספח או למסמך שלא צורף",
  blank_field: "שדה שנותר ריק בחוזה",
} as const;
export type UnverifiableReason = keyof typeof UNVERIFIABLE_REASONS;
export const UNVERIFIABLE_REASON_KEYS = Object.keys(UNVERIFIABLE_REASONS) as [UnverifiableReason, ...UnverifiableReason[]];
