const questions = {
  monthly_rent: "מה שכר הדירה החודשי?",
  rooms: "כמה חדרים יש בדירה?",
  available_from: "מתי אפשר להיכנס לדירה?",
  pets_allowed: "האם מותר להחזיק בעלי חיים בדירה?",
  shelter_available: "האם יש ממ״ד או מקלט זמין?",
  brokerage_fee: "האם יש דמי תיווך?",
} as const;

export type QuestionKey = keyof typeof questions;
export type Status = "draft_saved" | "invalid_score" | "below_threshold" |
  "address_review" | "invalid_model_output" | "model_unavailable" | "model_error";
export interface Outreach {
  status: Status;
  at: string;
  score: number | null;
  draft?: string;
  /** The student's own wording, written on the assistant page. `draft` stays as the process produced it. */
  edited?: string;
  /** When the student marked the message as sent. The site itself never sends. */
  sentAt?: string;
}
export type PickQuestions = (description: string, allowed: QuestionKey[]) => Promise<unknown>;

export const normalizeLocation = (value: string | null | undefined) =>
  (value ?? "").normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}]/gu, " ").trim().replace(/\s+/g, " ");

export async function prepareOutreach(
  listing: Partial<Record<QuestionKey, unknown>> & { match_score?: unknown; description?: string | null },
  hasAddressConflict: () => Promise<boolean>,
  choose: PickQuestions | null,
): Promise<Outreach> {
  const rawScore = listing.match_score;
  const score = typeof rawScore === "number" && Number.isFinite(rawScore) &&
    rawScore >= 0 && rawScore <= 100 ? rawScore : null;
  const finish = (status: Status, draft?: string): Outreach =>
    ({ status, at: new Date().toISOString(), score, ...(draft ? { draft } : {}) });

  if (score === null) return finish("invalid_score");
  if (score < 80) return finish("below_threshold");
  if (await hasAddressConflict()) return finish("address_review");
  if (!choose) return finish("model_unavailable");

  const allowed = (Object.keys(questions) as QuestionKey[]).filter((key) => {
    const value = listing[key];
    return value == null || (typeof value === "string" && value.trim() === "") ||
      ((key === "rooms" || key === "monthly_rent") && typeof value === "number" && value <= 0);
  });
  let result: unknown;
  try {
    result = await choose(listing.description ?? "", allowed);
  } catch {
    return finish("model_error");
  }

  if (!result || typeof result !== "object" || Object.keys(result).length !== 1 ||
      !("question_keys" in result)) return finish("invalid_model_output");
  const keys = result.question_keys;
  if (!Array.isArray(keys) || keys.length > 3 ||
      !keys.every((key) => typeof key === "string" && allowed.includes(key as QuestionKey)) ||
      new Set(keys).size !== keys.length) return finish("invalid_model_output");
  if (await hasAddressConflict()) return finish("address_review");

  const followup = keys.length
    ? (keys as QuestionKey[]).map((key) => questions[key]).join(" ")
    : "אפשר לתאם זמן לראות אותה?";
  return finish("draft_saved", `שלום, אני מתעניין/ת בדירה שפרסמת. ${followup}`);
}
