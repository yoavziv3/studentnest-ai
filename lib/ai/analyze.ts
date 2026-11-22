import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ExtractionSchema, type Extraction } from "./schema";
import { PROMPT_VERSION, SYSTEM_PROMPT, buildUserPrompt, type PromptContext } from "./prompt";

export type AiMode = "live" | "mock";

export interface AnalyzeResult {
  mode: AiMode;
  modelVersion: string;
  promptVersion: string;
  raw: string;
  parsed: Extraction | null;
  validationErrors: string | null;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
}

export function aiMode(): AiMode {
  return process.env.ANTHROPIC_API_KEY ? "live" : "mock";
}

export function aiModel(): string {
  return process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
}

const MOCK_DIR = path.join(process.cwd(), "fixtures", "ai");

/**
 * Deterministic recorded fixture lookup for MOCK mode. Files are named by message external id.
 * Missing fixture => explicit low-confidence "needs review" result (never a fake success).
 */
function mockExtraction(ctx: PromptContext): { raw: string; parsed: Extraction | null; errors: string | null } {
  const file = path.join(MOCK_DIR, `${ctx.message.externalId}.json`);
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, "utf8");
    const res = ExtractionSchema.safeParse(JSON.parse(raw));
    return { raw, parsed: res.success ? res.data : null, errors: res.success ? null : JSON.stringify(res.error.issues) };
  }
  const fallback: Extraction = {
    summary_he: "אין ניתוח AI זמין להודעה זו (מצב MOCK ללא הקלטה). יש לקרוא את ההודעה המקורית.",
    detected_intent: "OTHER",
    proposed_status: null,
    facts: [],
    next_actions: [{ title_he: "לקרוא את ההודעה ולעדכן סטטוס ידנית", due_at: null }],
    confidence: 0,
    needs_human_review: true,
    review_reason_he: "מצב MOCK: לא קיימת הקלטה להודעה זו ואין מפתח AI מוגדר.",
  };
  return { raw: JSON.stringify(fallback), parsed: fallback, errors: null };
}

export async function analyzeMessage(ctx: PromptContext): Promise<AnalyzeResult> {
  const t0 = Date.now();
  if (aiMode() === "mock") {
    const m = mockExtraction(ctx);
    return {
      mode: "mock",
      modelVersion: "MOCK-recorded-fixture",
      promptVersion: PROMPT_VERSION,
      raw: m.raw,
      parsed: m.parsed,
      validationErrors: m.errors,
      latencyMs: Date.now() - t0,
    };
  }

  const client = new Anthropic();
  const model = aiModel();
  const response = await client.messages.parse({
    model,
    max_tokens: 4096,
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: buildUserPrompt(ctx) }],
    output_config: { format: zodOutputFormat(ExtractionSchema), effort: "medium" },
  });

  const rawText = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  let parsed: Extraction | null = response.parsed_output ?? null;
  let errors: string | null = null;
  if (!parsed) {
    try {
      const res = ExtractionSchema.safeParse(JSON.parse(rawText));
      if (res.success) parsed = res.data;
      else errors = JSON.stringify(res.error.issues);
    } catch (e) {
      errors = `invalid JSON: ${(e as Error).message}`;
    }
  }
  if (response.stop_reason === "refusal") errors = `refusal: ${response.stop_details?.category ?? "unknown"}`;

  return {
    mode: "live",
    modelVersion: model,
    promptVersion: PROMPT_VERSION,
    raw: rawText,
    parsed,
    validationErrors: errors,
    latencyMs: Date.now() - t0,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}
