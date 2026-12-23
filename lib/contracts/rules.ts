import type { ContractReport, ModelOutput, ModelRow, QuoteCheck, ReportCitation, ReportRow } from "./schema";
import { compact, locateQuote, maskPersonal, tidyQuote } from "./quotes";
import { DETAILS, LEVELS, SIGNALS, TOPICS, TOPIC_HE, levelOf, type Level, type Signal, type TopicKey } from "./topics";

/**
 * Process 4, the part that is code: everything the instruction file states as a fixed rule is applied
 * here to the model's answer, so the report does not depend on the model keeping the rule.
 *  - every one of the fifteen topics has a row;
 *  - every quote is looked up in the file, the page number is corrected, and a quote that is not in the
 *    file is not shown as a verified finding;
 *  - the attention level is computed from the conditions the model reported, by the precedence rule;
 *  - the counts, the list of missing information and the list of questions are built from the rows.
 */

export interface ReportContext {
  fileName: string;
  analyzedAt: Date;
  pageCount: number;
  /** Text of each page as the code read it, or null when the file has no text the code can read. */
  pages: string[] | null;
}

const clean = (s: string | null | undefined): string | null => {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t ? tidyQuote(maskPersonal(t)) : null;
};

/** A row for a topic that the contract does not deal with, or that the model left out. */
const missingRow = (topic: TopicKey, addedByCode: boolean): ReportRow => ({
  topic,
  status: "not_found",
  unverifiableReason: null,
  section: null,
  page: null,
  quote: null,
  quoteCheck: "none",
  explanation: "החוזה אינו מתייחס לנושא זה.",
  signals: ["missing"],
  level: levelOf(["missing"]),
  question: `החוזה אינו מתייחס לנושא "${TOPIC_HE[topic]}". מה מוסכם בינינו בנושא זה, ואפשר להוסיף זאת לחוזה?`,
  ...(addedByCode ? { addedByCode: true as const } : {}),
});

function checkQuote(quoteText: string | null | undefined, statedPage: number | null | undefined, pages: string[] | null): { quoteCheck: QuoteCheck; page: number | null } {
  const quote = (quoteText ?? "").trim();
  const page = statedPage && statedPage > 0 ? statedPage : null; // the model writes 0 for "no page"
  if (!quote) return { quoteCheck: "none", page };
  if (!pages) return { quoteCheck: "no_text_layer", page };
  const at = locateQuote(quote, pages, page);
  if (!at.found) {
    // a scanned page inside a file that otherwise has text: the code cannot compare anything on it
    const scanned = page != null && page >= 1 && page <= pages.length && compact(pages[page - 1]).length < 20;
    return { quoteCheck: scanned ? "no_text_layer" : "not_in_file", page };
  }
  return { quoteCheck: at.page === page ? "verified" : "page_corrected", page: at.page };
}

/** The conditions of a row after the fixed rules, in a stable order. */
function settleSignals(row: ModelRow, quoteCheck: QuoteCheck, notes: string[]): { status: ModelRow["status"]; signals: Signal[] } {
  const label = TOPIC_HE[row.topic];
  let status = row.status;
  const set = new Set<Signal>(row.signals);

  // A quote the code found in the file was read, so "illegible" or "missing page" cannot be the reason
  // it is unverifiable. (This also closes the known fault of marking a future date as unverifiable.)
  if (status === "unverifiable" && (quoteCheck === "verified" || quoteCheck === "page_corrected") && row.unverifiable_reason !== "missing_attachment" && row.unverifiable_reason !== "blank_field") {
    status = "found";
    notes.push(`בנושא "${label}" הוסר הסימון "לא ניתן לאימות": הציטוט אותר בקובץ.`);
  }
  // A quote that is not in the file is not a verified finding.
  if (quoteCheck === "not_in_file" && status === "found") {
    status = "unverifiable";
    notes.push(`בנושא "${label}" הציטוט לא אותר בקובץ, ולכן הממצא סומן "לא ניתן לאימות".`);
  }
  if (status === "found" && !row.quote) {
    status = "unclear";
    notes.push(`בנושא "${label}" לא צורף ציטוט, ולכן הממצא סומן כלא ברור.`);
  }

  if (status === "not_found") { set.clear(); set.add("missing"); }
  if (status === "unclear" || status === "unverifiable") set.add("unclear");
  if (status === "found") set.delete("missing");
  // "Clear, with no significant limitation" cannot hold together with any other condition.
  if (set.has("clear_no_limit") && set.size > 1) {
    set.delete("clear_no_limit");
    if (status === "found") notes.push(`בנושא "${label}" הוסר התנאי "ברור וללא מגבלה משמעותית", כי דווח בו גם תנאי אחר.`);
  }
  if (set.size === 0) set.add(status === "found" ? "clear_no_limit" : "unclear");
  return { status, signals: (Object.keys(SIGNALS) as Signal[]).filter((s) => set.has(s)) };
}

export function buildReport(model: ModelOutput, ctx: ReportContext): ContractReport {
  const notes: string[] = [];
  const checks = { quotes: 0, verified: 0, pageCorrected: 0, notInFile: 0, rowsAdded: 0, levelsSet: 0, notes };
  const tally = (c: QuoteCheck) => {
    if (c === "none") return;
    checks.quotes++;
    if (c === "verified") checks.verified++;
    if (c === "page_corrected") { checks.verified++; checks.pageCorrected++; }
    if (c === "not_in_file") checks.notInFile++;
  };
  const cite = (c: { section: string; page: number; quote: string }): ReportCitation => {
    const q = checkQuote(c.quote, c.page, ctx.pages);
    tally(q.quoteCheck);
    return { section: clean(c.section), page: q.page, quote: clean(c.quote), quoteCheck: q.quoteCheck };
  };

  const rows: ReportRow[] = [];
  for (const { key } of TOPICS) {
    const mine = model.rows.filter((r) => r.topic === key);
    if (mine.length === 0) {
      rows.push(missingRow(key, true));
      checks.rowsAdded++;
      notes.push(`המודל לא החזיר שורה לנושא "${TOPIC_HE[key]}"; נוספה שורה "לא נמצא בחוזה".`);
      continue;
    }
    for (const r of mine) {
      if (r.status === "not_found") {
        const base = missingRow(key, false);
        rows.push({ ...base, explanation: clean(r.explanation) ?? base.explanation, question: clean(r.question) ?? base.question });
        continue;
      }
      const q = checkQuote(r.quote, r.page, ctx.pages);
      tally(q.quoteCheck);
      if (q.quoteCheck === "page_corrected") notes.push(`בנושא "${TOPIC_HE[key]}" תוקן מספר העמוד של הציטוט: ${r.page ?? "חסר"} ← ${q.page}.`);
      const settled = settleSignals(r, q.quoteCheck, notes);
      const level = levelOf(settled.signals);
      checks.levelsSet++;
      rows.push({
        topic: key,
        status: settled.status,
        unverifiableReason: settled.status === "unverifiable" ? r.unverifiable_reason : null,
        section: clean(r.section),
        page: q.page,
        quote: clean(r.quote),
        quoteCheck: q.quoteCheck,
        explanation: clean(r.explanation) ?? "",
        signals: settled.signals,
        level,
        // an unclear or unverifiable finding always leaves something to ask
        question: clean(r.question) ?? (settled.status === "found" ? null : `הסעיף בנושא "${TOPIC_HE[key]}" אינו ברור לי. אפשר להבהיר מה הכוונה?`),
      });
    }
  }

  const contradictions = model.contradictions.map((c) => ({ topic: c.topic, first: cite(c.first), second: cite(c.second), explanation: clean(c.explanation) ?? "" }));

  const counts = Object.fromEntries(LEVELS.map((l) => [l, rows.filter((r) => r.level === l).length])) as Record<Level, number>;

  const seen = new Set<string>();
  const unique = (text: string | null): text is string => {
    const k = compact(text ?? "");
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  };
  const questionTexts = [
    ...rows.map((r) => ({ topic: r.topic, text: r.question })),
    ...model.contradictions.map((c) => ({ topic: c.topic, text: clean(c.question) })),
  ].filter((q): q is { topic: TopicKey; text: string } => unique(q.text));
  const questions = questionTexts.map((q, i) => ({ id: `q${i + 1}`, ...q }));

  seen.clear();
  const missing = [
    ...rows.filter((r) => r.status === "not_found").map((r) => `${TOPIC_HE[r.topic]}: לא נמצא בחוזה`),
    ...model.missing_details.map((m) => clean(m)),
    ...(model.partial ? [`הניתוח חלקי: ${clean(model.partial_reason) ?? "נראה שחסר עמוד או חלק מהחוזה"}`] : []),
  ].filter(unique);

  const details = DETAILS.map(({ key }) => {
    const d = model.details.find((x) => x.field === key);
    const q = checkQuote(d?.quote ?? null, d?.page ?? null, ctx.pages);
    tally(q.quoteCheck);
    // a value whose quote is not in the file is not shown as a fact of the contract
    const value = q.quoteCheck === "not_in_file" ? null : clean(d?.value);
    return { field: key, value, page: value ? q.page : null, quoteCheck: q.quoteCheck };
  });

  return {
    fileName: ctx.fileName,
    analyzedAt: ctx.analyzedAt.toISOString(),
    pageCount: ctx.pageCount,
    textLayer: ctx.pages != null,
    partial: model.partial,
    partialReason: model.partial ? clean(model.partial_reason) : null,
    summary: clean(model.summary) ?? "",
    details,
    rows,
    counts,
    missing,
    contradictions,
    questions,
    checks,
  };
}
