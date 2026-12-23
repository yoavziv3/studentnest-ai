import type { ContractReport, QuoteCheck, ReportRow } from "./schema";
import { NOT_FOUND_HE, UNVERIFIABLE_HE, UNVERIFIABLE_REASONS } from "./topics";

/** Wording shared by the page and the DOCX report, so both say the same thing about a row. */

export const STATE_HE: Record<string, string> = {
  done: "נותח",
  unreadable: "קובץ לא קריא",
  not_a_lease: "אינו חוזה שכירות",
  failed: "הניתוח נכשל",
};

/** What the code found when it compared the quote with the file; null when there is nothing to add. */
export function quoteNoteHe(check: QuoteCheck): string | null {
  if (check === "not_in_file") return "הציטוט לא אותר בקובץ, ולכן אינו מוצג כממצא מאומת";
  if (check === "no_text_layer") return "לא נבדק אוטומטית מול הקובץ (עמוד סרוק)";
  return null;
}

/** The "quote" cell of a row. */
export function quoteCellHe(row: Pick<ReportRow, "status" | "quote" | "unverifiableReason">): string {
  if (row.status === "not_found") return NOT_FOUND_HE;
  const reason = row.status === "unverifiable" ? `${UNVERIFIABLE_HE}${row.unverifiableReason ? `: ${UNVERIFIABLE_REASONS[row.unverifiableReason]}` : ""}` : null;
  if (!row.quote) return reason ?? "אין ציטוט";
  return reason ? `"${row.quote}" (${reason})` : `"${row.quote}"`;
}

export const dash = (v: string | number | null | undefined): string => (v == null || v === "" ? "—" : String(v));

/** One line about the code's checks, for the page and the report. */
export function checksLineHe(r: ContractReport): string {
  const c = r.checks;
  if (!r.textLayer) return `בקובץ אין טקסט שהקוד יכול לקרוא (סריקה), ולכן ${c.quotes} הציטוטים לא הושוו אוטומטית לקובץ. יש לבדוק אותם ידנית.`;
  const parts = [`${c.verified} מתוך ${c.quotes} ציטוטים אותרו בקובץ`];
  if (c.pageCorrected) parts.push(`ב-${c.pageCorrected} מהם תוקן מספר העמוד`);
  if (c.notInFile) parts.push(`${c.notInFile} לא אותרו ואינם מוצגים כממצא מאומת`);
  if (c.rowsAdded) parts.push(`${c.rowsAdded} נושאים הושלמו בקוד`);
  return `${parts.join("; ")}.`;
}

export function parseReport(text: string | null | undefined): ContractReport | null {
  if (!text) return null;
  try { return JSON.parse(text) as ContractReport; } catch { return null; }
}

/** A detail of the summary: what the contract says, or why there is nothing to show. */
export function detailValueHe(d: { value: string | null; quoteCheck: string }): string {
  if (d.value) return d.value;
  return d.quoteCheck === "not_in_file" ? UNVERIFIABLE_HE : NOT_FOUND_HE;
}
