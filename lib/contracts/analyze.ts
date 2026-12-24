import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "@/lib/db";
import { withinLimit } from "@/lib/auth/limits";
import { logAudit } from "@/lib/crm/service";
import { contractModel, contractModelName, type ContractModel } from "./model";
import { readPdfText } from "./pdf-text";
import { CONTRACT_PROMPT_VERSION } from "./prompt";
import { compact, maskPersonal } from "./quotes";
import { buildReport } from "./rules";
import { ModelOutputSchema, type ModelOutput } from "./schema";
import { LEVEL_HE } from "./topics";

/**
 * Process 4, one run: one PDF lease contract in, one stored report out.
 *   file checks (code) → text of each page (code) → reading and extraction (model)
 *   → fixed rules and quote verification (code) → saved report, from which the DOCX is generated.
 * The PDF is not stored. The site never contacts the landlord.
 */

export const CONTRACT_MAX_BYTES = 10 * 1024 * 1024;
export const CONTRACT_MAX_PAGES = 40;
export const CONTRACTS_PER_DAY = 20;
const TZ = process.env.APP_TIMEZONE || "Asia/Jerusalem";

export type AnalyzeStage = "file" | "model" | "checks";
export type AnalysisState = "done" | "unreadable" | "not_a_lease" | "failed";
export type AnalyzeOutcome =
  | { ok: true; id: string; state: AnalysisState; message: string | null }
  /** Nothing was saved: the upload itself was refused. */
  | { ok: false; error: string };

interface Step { step: string; ok: boolean; note?: string }

export interface AnalyzeOptions {
  candidateId?: string | null;
  /** Injected in tests; otherwise the live model. */
  model?: ContractModel | null;
  onStage?: (stage: AnalyzeStage, detail?: string) => void;
  now?: Date;
}

/** The file name as it is shown and stored: no path, no control characters. */
export function cleanFileName(name: string): string {
  const base = (name.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 120);
  return base || "contract.pdf";
}

const isPdf = (bytes: Uint8Array) => bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // "%PDF"

/** Enum values can come back with different capitalisation; the schema itself is lower case. */
function lowerEnums(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  const o = value as Record<string, unknown>;
  const low = (v: unknown) => (typeof v === "string" ? v.toLowerCase() : v);
  const row = (r: unknown) => (r && typeof r === "object" ? { ...(r as object), topic: low((r as Record<string, unknown>).topic), status: low((r as Record<string, unknown>).status), unverifiable_reason: low((r as Record<string, unknown>).unverifiable_reason), signals: Array.isArray((r as Record<string, unknown>).signals) ? ((r as Record<string, unknown>).signals as unknown[]).map(low) : (r as Record<string, unknown>).signals } : r);
  return {
    ...o,
    rows: Array.isArray(o.rows) ? o.rows.map(row) : o.rows,
    details: Array.isArray(o.details) ? o.details.map((d) => (d && typeof d === "object" ? { ...(d as object), field: low((d as Record<string, unknown>).field) } : d)) : o.details,
    contradictions: Array.isArray(o.contradictions) ? o.contradictions.map((c) => (c && typeof c === "object" ? { ...(c as object), topic: low((c as Record<string, unknown>).topic) } : c)) : o.contradictions,
  };
}

export function parseModelOutput(raw: string): { ok: true; output: ModelOutput } | { ok: false; error: string } {
  let json: unknown;
  try {
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    json = JSON.parse(start >= 0 && end > start ? raw.slice(start, end + 1) : raw);
  } catch (e) {
    return { ok: false, error: `invalid JSON: ${(e as Error).message}` };
  }
  const res = ModelOutputSchema.safeParse(lowerEnums(json));
  return res.success ? { ok: true, output: res.data } : { ok: false, error: JSON.stringify(res.error.issues.slice(0, 5)) };
}

export async function analyzeContract(userId: string, file: { name: string; bytes: Uint8Array }, opts: AnalyzeOptions = {}): Promise<AnalyzeOutcome> {
  const t0 = Date.now();
  const now = opts.now ?? new Date();
  const fileName = cleanFileName(file.name);
  const injected = opts.model !== undefined;

  if (file.bytes.length === 0) return { ok: false, error: "הקובץ ריק." };
  if (file.bytes.length > CONTRACT_MAX_BYTES) return { ok: false, error: `הקובץ גדול מדי (עד ${CONTRACT_MAX_BYTES / 1024 / 1024}MB).` };
  if (!isPdf(file.bytes)) return { ok: false, error: "אפשר להעלות קובץ PDF בלבד." };

  let candidateId: string | null = null;
  if (opts.candidateId) {
    const cand = await prisma.candidate.findFirst({ where: { id: opts.candidateId, userId }, select: { id: true } });
    if (!cand) return { ok: false, error: "הדירה שנבחרה לא נמצאה." };
    candidateId = cand.id;
  }

  // Each contract is a paid model call, so one account gets a ceiling per minute and per day.
  if (!injected) {
    if (!(await withinLimit("AI_LIMITER", `contract:${userId}`))) return { ok: false, error: "יותר מדי ניתוחים בדקה אחת. נסו שוב בעוד דקה." };
    const today = await prisma.ingestionRun.count({ where: { userId, provider: "contracts", startedAt: { gte: new Date(Date.now() - 86400_000) } } });
    if (today >= CONTRACTS_PER_DAY) return { ok: false, error: `הגעתם למכסה של ${CONTRACTS_PER_DAY} חוזים ב-24 שעות. אפשר להמשיך מחר.` };
  }

  const steps: Step[] = [{ step: "received", ok: true, note: `${fileName} · ${Math.round(file.bytes.length / 1024)}KB` }];
  const run = await prisma.ingestionRun.create({ data: { userId, provider: "contracts", trigger: "manual", mode: injected ? "test" : "live", inputCount: 1 } });
  let modelVersion = injected ? "test-model" : contractModelName();
  let tokens: { in?: number; out?: number } | undefined;

  const save = async (state: AnalysisState, data: { pageCount?: number; partial?: boolean; report?: string; failure?: string }) => {
    const row = await prisma.contractAnalysis.create({
      data: {
        userId, candidateId, fileName, fileSize: file.bytes.length, state,
        pageCount: data.pageCount ?? 0, partial: data.partial ?? false, report: data.report ?? null, failure: data.failure ?? null,
        modelVersion, promptVersion: CONTRACT_PROMPT_VERSION, latencyMs: Date.now() - t0,
        inputTokens: tokens?.in ?? null, outputTokens: tokens?.out ?? null,
      },
    });
    await prisma.ingestionRun.update({
      where: { id: run.id },
      data: {
        endedAt: new Date(), latencyMs: Date.now() - t0, outputCount: state === "done" ? 1 : 0, skippedCount: state === "done" ? 0 : 1,
        failures: state === "failed" && data.failure ? JSON.stringify([data.failure]) : null,
        log: JSON.stringify({ steps, analysisId: row.id, ...(tokens ? { tokens } : {}) }),
      },
    });
    return { ok: true as const, id: row.id, state, message: data.failure ?? null };
  };

  // 1. The file, as the code reads it
  opts.onStage?.("file");
  const text = await readPdfText(file.bytes);
  if (!text.ok) {
    const failure = text.reason === "encrypted" ? "הקובץ מוגן בסיסמה ולכן אינו קריא. יש להעלות קובץ PDF תקין, בלי סיסמה." : "הקובץ אינו קריא: לא ניתן לפתוח אותו כקובץ PDF. יש להעלות קובץ תקין.";
    steps.push({ step: "file", ok: false, note: text.reason });
    return save("unreadable", { failure });
  }
  const pageCount = text.pages.length;
  if (pageCount === 0) { steps.push({ step: "file", ok: false, note: "no pages" }); return save("unreadable", { failure: "הקובץ אינו קריא: אין בו עמודים. יש להעלות קובץ תקין." }); }
  if (pageCount > CONTRACT_MAX_PAGES) { steps.push({ step: "file", ok: false, note: `${pageCount} pages` }); return save("failed", { pageCount, failure: `בקובץ ${pageCount} עמודים. אפשר לנתח חוזה של עד ${CONTRACT_MAX_PAGES} עמודים.` }); }
  // a scan has pages but (almost) no text; the model can still read it, the code cannot compare quotes
  const textLayer = compact(text.pages.join("")).length >= 200;
  steps.push({ step: "file", ok: true, note: `${pageCount} עמודים${textLayer ? "" : " · בלי שכבת טקסט"}` });

  // 2. The model reads the contract
  const model = injected ? opts.model : contractModel();
  if (!model) { steps.push({ step: "model", ok: false, note: "no key" }); return save("failed", { pageCount, failure: "לא הוגדר מפתח AI, ולכן אי אפשר לנתח חוזים." }); }
  opts.onStage?.("model");
  let raw: string;
  try {
    const answer = await model({ pdfBase64: Buffer.from(file.bytes).toString("base64"), fileName, today: formatInTimeZone(now, TZ, "dd.MM.yyyy") }, (chars) => opts.onStage?.("model", String(chars)));
    modelVersion = answer.model;
    tokens = { in: answer.inputTokens, out: answer.outputTokens };
    if (answer.stopReason && answer.stopReason !== "end_turn") {
      steps.push({ step: "model", ok: false, note: `stop: ${answer.stopReason}` });
      return save("failed", { pageCount, failure: answer.stopReason === "max_tokens" ? "תשובת המודל נקטעה לפני סופה. נסו שוב, או העלו חוזה קצר יותר." : "המודל לא השלים את הניתוח. נסו שוב." });
    }
    raw = answer.raw;
  } catch (e) {
    steps.push({ step: "model", ok: false, note: (e as Error).message.slice(0, 200) });
    return save("failed", { pageCount, failure: "התקבלה שגיאה בהפעלת המודל. נסו שוב בעוד רגע." });
  }
  steps.push({ step: "model", ok: true, note: `${modelVersion} · ${Date.now() - t0}ms` });

  // 3. The answer must have the agreed structure
  const parsed = parseModelOutput(raw);
  if (!parsed.ok) { steps.push({ step: "validate", ok: false, note: parsed.error.slice(0, 300) }); return save("failed", { pageCount, failure: "תשובת המודל נכשלה בבדיקת התקינות, ולכן לא הופק דוח. נסו שוב." }); }
  steps.push({ step: "validate", ok: true });
  const out = parsed.output;

  if (!out.readable) {
    const why = maskPersonal(out.unreadable_reason.replace(/\s+/g, " ").trim()).replace(/[.\s]+$/, "");
    steps.push({ step: "readable", ok: false, note: why || undefined });
    return save("unreadable", { pageCount, failure: `הקובץ אינו קריא${why ? `: ${why}` : ""}. יש להעלות קובץ תקין.` });
  }
  if (!out.is_lease_contract) {
    steps.push({ step: "readable", ok: false, note: "not a lease" });
    return save("not_a_lease", { pageCount, failure: "המסמך שהועלה אינו נראה כחוזה שכירות, ולכן לא נותח." });
  }

  // 4. Fixed rules and quote verification, in code
  opts.onStage?.("checks");
  const report = buildReport(out, { fileName, analyzedAt: now, pageCount, pages: textLayer ? text.pages : null });
  const c = report.checks;
  steps.push({ step: "topics", ok: c.rowsAdded === 0, note: c.rowsAdded ? `${c.rowsAdded} נושאים הושלמו בקוד` : "15 נושאים" });
  steps.push({ step: "quotes", ok: c.notInFile === 0, note: textLayer ? `${c.verified}/${c.quotes} אותרו בקובץ${c.pageCorrected ? `, ${c.pageCorrected} תיקוני עמוד` : ""}` : "בלי שכבת טקסט" });
  steps.push({ step: "levels", ok: true, note: `גבוהה ${report.counts.high} · בינונית ${report.counts.medium} · נמוכה ${report.counts.low}` });

  const saved = await save("done", { pageCount, partial: report.partial, report: JSON.stringify(report) });
  if (candidateId) {
    await logAudit(candidateId, "ai", "contract", `נותח חוזה השכירות "${fileName}"\u200f: ${report.counts.high} שורות ברמת תשומת לב ${LEVEL_HE.high}, ${report.counts.medium} ${LEVEL_HE.medium}, ${report.counts.low} ${LEVEL_HE.low}. הדוח ממתין לבדיקה שלכם.`, { analysisId: saved.id });
  }
  return saved;
}
