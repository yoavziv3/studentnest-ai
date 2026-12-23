import { z } from "zod";
import { CandidateStatusSchema } from "@/lib/crm/status";

export const INTENTS = [
  "VIEWING_PROPOSAL",
  "VIEWING_CONFIRMATION",
  "VIEWING_CANCELLED",
  "AVAILABLE",
  "UNAVAILABLE",
  "PRICE_OR_TERMS",
  "NEGOTIATION",
  "CONTRACT_SENT",
  "QUESTION",
  "GREETING_OR_SMALLTALK",
  "OTHER",
] as const;
export type Intent = (typeof INTENTS)[number];

export const INTENT_LABELS_HE: Record<Intent, string> = {
  VIEWING_PROPOSAL: "הצעת מועד לסיור",
  VIEWING_CONFIRMATION: "אישור סיור",
  VIEWING_CANCELLED: "ביטול סיור",
  AVAILABLE: "הדירה זמינה",
  UNAVAILABLE: "הדירה לא זמינה",
  PRICE_OR_TERMS: "מחיר / תנאים",
  NEGOTIATION: "משא ומתן",
  CONTRACT_SENT: "נשלח חוזה",
  QUESTION: "שאלה",
  GREETING_OR_SMALLTALK: "ברכה / שיחת חולין",
  OTHER: "אחר",
};

export const FACT_FIELDS = [
  "viewing_time",
  "monthly_rent",
  "deposit",
  "extra_charges",
  "availability_date",
  "availability",
  "contract_length_months",
  "furnished",
  "other",
] as const;

export const FACT_LABELS_HE: Record<(typeof FACT_FIELDS)[number], string> = {
  viewing_time: "מועד סיור",
  monthly_rent: "שכר דירה",
  deposit: "פיקדון",
  extra_charges: "תשלומים נוספים",
  availability_date: "תאריך כניסה",
  availability: "זמינות",
  contract_length_months: "משך החוזה בחודשים",
  furnished: "ריהוט",
  other: "פרט נוסף",
};

export const FactSchema = z.object({
  field: z.enum(FACT_FIELDS),
  value: z.string().describe("The extracted value as text. Dates/times as ISO 8601 with +02:00/+03:00 offset when a specific time is mentioned."),
  evidence_quote: z.string().describe("Verbatim snippet from the message that supports this fact."),
});

export const NextActionSchema = z.object({
  title_he: z.string(),
  due_at: z.string().nullable().describe("ISO 8601 or null"),
});

/** Stable structured output contract for a single analyzed message. */
export const ExtractionSchema = z.object({
  summary_he: z.string().describe("One or two Hebrew sentences summarizing what the sender said. Never add facts not in the message."),
  detected_intent: z.enum(INTENTS),
  proposed_status: CandidateStatusSchema.exclude(["NEEDS_CONTACT"]).nullable().describe(
    "Suggested pipeline status. VIEWING_PROPOSED when a viewing or a time for one is offered; VIEWING_CONFIRMED ONLY when the writer accepts a time the other side proposed or states that the viewing is set.",
  ),
  facts: z.array(FactSchema),
  next_actions: z.array(NextActionSchema),
  confidence: z.number().min(0).max(1),
  needs_human_review: z.boolean(),
  review_reason_he: z.string().nullable(),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

/** Full analysis record (deterministic identifiers are added by code, never by the model). */
export const AnalysisOutputSchema = ExtractionSchema.extend({
  candidate_id: z.string().nullable(),
  source: z.enum(["whatsapp", "email"]),
  message_external_id: z.string(),
});
export type AnalysisOutput = z.infer<typeof AnalysisOutputSchema>;
