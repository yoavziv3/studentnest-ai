import { z } from "zod";
import { DETAIL_KEYS, SIGNAL_KEYS, TOPIC_KEYS, UNVERIFIABLE_REASON_KEYS, type DetailKey, type Level, type Signal, type TopicKey, type UnverifiableReason } from "./topics";

/**
 * What the model returns for one contract. Every field is required. The API allows only a few fields
 * that may be null (16 in one schema), so null is kept for the table rows, where "no value" matters
 * most; elsewhere a missing text is "" and a missing page is 0.
 */
const Cited = { section: z.string().nullable(), page: z.number().int().nullable(), quote: z.string().nullable() };
const CitedPlain = { section: z.string(), page: z.number().int(), quote: z.string() };

export const ModelRowSchema = z.object({
  topic: z.enum(TOPIC_KEYS),
  status: z.enum(["found", "not_found", "unclear", "unverifiable"]),
  unverifiable_reason: z.enum(UNVERIFIABLE_REASON_KEYS).nullable(),
  ...Cited,
  explanation: z.string(),
  signals: z.array(z.enum(SIGNAL_KEYS)),
  question: z.string().nullable(),
});

export const ModelOutputSchema = z.object({
  readable: z.boolean(),
  unreadable_reason: z.string(),
  is_lease_contract: z.boolean(),
  partial: z.boolean(),
  partial_reason: z.string(),
  summary: z.string(),
  details: z.array(z.object({ field: z.enum(DETAIL_KEYS), value: z.string().nullable(), page: z.number().int(), quote: z.string() })),
  rows: z.array(ModelRowSchema),
  contradictions: z.array(z.object({
    topic: z.enum(TOPIC_KEYS),
    first: z.object(CitedPlain),
    second: z.object(CitedPlain),
    explanation: z.string(),
    question: z.string(),
  })),
  missing_details: z.array(z.string()),
});

export type ModelRow = z.infer<typeof ModelRowSchema>;
export type ModelOutput = z.infer<typeof ModelOutputSchema>;

/** How the code's check of a quote against the file ended. */
export type QuoteCheck =
  | "verified" // found in the file, on the page the model gave
  | "page_corrected" // found in the file on another page; the page number was corrected
  | "not_in_file" // not found in the file: it is not shown as a verified finding
  | "no_text_layer" // the file has no readable text for the code (a scan), so nothing could be compared
  | "none"; // the row has no quote

export interface ReportRow {
  topic: TopicKey;
  status: ModelRow["status"];
  unverifiableReason: UnverifiableReason | null;
  section: string | null;
  page: number | null;
  quote: string | null;
  quoteCheck: QuoteCheck;
  explanation: string;
  signals: Signal[];
  level: Level;
  question: string | null;
  /** The model returned no row for this topic, so the code added one. */
  addedByCode?: true;
}

export interface ReportCitation { section: string | null; page: number | null; quote: string | null; quoteCheck: QuoteCheck }

export interface ContractReport {
  fileName: string;
  analyzedAt: string; // ISO
  pageCount: number;
  /** False when the code could read no text from the file (a scan): quotes were then not compared. */
  textLayer: boolean;
  partial: boolean;
  partialReason: string | null;
  summary: string;
  details: { field: DetailKey; value: string | null; page: number | null; quoteCheck: QuoteCheck }[];
  rows: ReportRow[];
  counts: Record<Level, number>;
  missing: string[];
  contradictions: { topic: TopicKey; first: ReportCitation; second: ReportCitation; explanation: string }[];
  questions: { id: string; topic: TopicKey; text: string }[];
  /** What the code checked and what it changed in the model's answer. */
  checks: { quotes: number; verified: number; pageCorrected: number; notInFile: number; rowsAdded: number; levelsSet: number; notes: string[] };
}
