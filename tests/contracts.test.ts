import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { ANALYSIS_COLUMNS, buildReportDocx, reportFileName } from "@/lib/contracts/docx";
import { readPdfText } from "@/lib/contracts/pdf-text";
import { compact, locateQuote, maskPersonal, tidyQuote } from "@/lib/contracts/quotes";
import { buildReport } from "@/lib/contracts/rules";
import { DISCLAIMER_HE, LEVEL_COLOR, TOPICS, levelOf } from "@/lib/contracts/topics";
import { CONTRACT_3_ANSWER } from "./contract-fixtures";

const pdf = (name: string) => new Uint8Array(fs.readFileSync(`fixtures/contracts/${name}.pdf`));
const text3 = await readPdfText(pdf("contract-3-missing-contradicting"));
if (!text3.ok) throw new Error("fixture PDF could not be read");
const pages = text3.pages;
const report = buildReport(CONTRACT_3_ANSWER, { fileName: "contract-3-missing-contradicting.pdf", analyzedAt: new Date("2026-12-22T10:00:00Z"), pageCount: pages.length, pages });
const rowsOf = (topic: string) => report.rows.filter((r) => r.topic === topic);

describe("reading the text of a PDF", () => {
  it("returns each page with its lines in reading order", () => {
    expect(pages).toHaveLength(2);
    expect(pages[0]).toContain("דמי השכירות החודשיים הם 3,500 ש\"ח.");
    expect(pages[1]).toContain("תיקונים במושכר יבוצעו בהתאם לנסיבות.");
  });
  it("reports a file that is not a readable PDF", async () => {
    expect(await readPdfText(new TextEncoder().encode("%PDF-1.7\nthis is not really a pdf"))).toEqual({ ok: false, reason: "damaged" });
  });
});

describe("checking a quote against the file", () => {
  it("ignores spacing, punctuation and quote marks", () => {
    expect(compact("דמי  השכירות: 3,500 ש״ח.")).toBe(compact("דמי השכירות 3,500 ש\"ח"));
    expect(locateQuote("דמי השכירות החודשיים הם 3,500 ש״ח", pages, 1)).toEqual({ found: true, page: 1 });
  });
  it("finds the quote on another page than the one given", () => {
    expect(locateQuote("תיקונים במושכר יבוצעו בהתאם לנסיבות.", pages, 1)).toEqual({ found: true, page: 2 });
  });
  it("accepts a quote that skips text with an ellipsis", () => {
    expect(locateQuote("השכירות תחל ביום 1 באוקטובר 2027 ... 31 ביולי 2028", pages, 1).found).toBe(true);
  });
  it("rejects a quote whose number differs from the file, and one that is too short to prove anything", () => {
    expect(locateQuote("דמי השכירות החודשיים הם 3,900 ש\"ח.", pages, 1).found).toBe(false);
    expect(locateQuote("השוכר ישלם למשכירה דמי שכירות בסך 3,500 ש\"ח לחודש, לא יאוחר מה-10 בכל חודש.", pages, 2).found).toBe(false);
    expect(locateQuote("ש\"ח", pages, 1).found).toBe(false);
  });
  it("matches when the pieces of a line come out of the PDF in another order", () => {
    const scrambled = ["ש\"ח. 3,500 דמי השכירות החודשיים הם\nחודשים. 12 תקופת השכירות היא"];
    expect(locateQuote("דמי השכירות החודשיים הם 3,500 ש\"ח.", scrambled, 1)).toEqual({ found: true, page: 1 });
    expect(locateQuote("דמי השכירות החודשיים הם 3,800 ש\"ח.", scrambled, 1).found).toBe(false);
  });
  it("masks identifiers the analysis does not need, and leaves money and dates alone", () => {
    expect(maskPersonal("ת\"ז 111111118, טלפון 054-1234567, a.b@example.com")).toBe("ת\"ז •••, טלפון •••, •••");
    expect(maskPersonal("פיקדון בסך 12,300 ש\"ח עד 31.12.2027, שטר על 50,000")).toBe("פיקדון בסך 12,300 ש\"ח עד 31.12.2027, שטר על 50,000");
  });
});

describe("punctuation that a right-to-left PDF puts on the wrong side", () => {
  it("turns brackets back and moves a hyphen or full stop to its side of the number", () => {
    expect(tidyQuote('3,200 ש"ח )שלושת אלפים ומאתיים שקלים חדשים(.')).toBe('3,200 ש"ח (שלושת אלפים ומאתיים שקלים חדשים).');
    expect(tidyQuote("ישולמו ב1- בכל חודש, מראש")).toBe("ישולמו ב-1 בכל חודש, מראש");
    expect(tidyQuote("ועד ליום 31 באוגוסט .2028")).toBe("ועד ליום 31 באוגוסט 2028.");
    expect(tidyQuote("יועלו דמי השכירות ב,8%- ובנוסף יוצמדו")).toBe("יועלו דמי השכירות ב-8%, ובנוסף יוצמדו");
    expect(tidyQuote("ישולמו ב12- המחאות דחויות")).toBe("ישולמו ב-12 המחאות דחויות");
  });
  it("leaves text that is already in order as it is", () => {
    for (const t of ["פיקדון (שלושה חודשים) בסך 12,300 ש\"ח.", "בין 1-3 ימים, לפי סעיף 3.1 ו-4.2", "עד ה-10 בכל חודש", "שיעור של 0.5 אחוז"]) expect(tidyQuote(t)).toBe(t);
  });
});

describe("the attention level", () => {
  it("takes the lowest level when conditions of several levels hold, as the instructions state", () => {
    expect(levelOf(["penalty"])).toBe("high");
    expect(levelOf(["penalty", "unclear"])).toBe("medium");
    expect(levelOf(["burdensome_term", "minor_clarification"])).toBe("low");
    expect(levelOf(["penalty", "unclear"], "highest")).toBe("high");
  });
});

describe("the fixed rules applied to the model's answer", () => {
  it("has at least one row for each of the fifteen topics, in the fixed order", () => {
    expect(TOPICS).toHaveLength(15);
    for (const t of TOPICS) expect(rowsOf(t.key).length).toBeGreaterThan(0);
    expect([...new Set(report.rows.map((r) => r.topic))]).toEqual(TOPICS.map((t) => t.key));
  });
  it("adds a 'not found' row with a question for a topic the model left out", () => {
    const [row] = rowsOf("replacement_tenant");
    expect(row).toMatchObject({ status: "not_found", addedByCode: true, level: "medium", signals: ["missing"], quote: null });
    expect(row.question).toContain("אפשרות להכנסת שוכר חלופי");
    expect(report.checks.rowsAdded).toBe(1);
  });
  it("classifies a missing topic as medium whatever conditions the model reported", () => {
    expect(rowsOf("early_exit")[0]).toMatchObject({ status: "not_found", signals: ["missing"], level: "medium" });
    expect(rowsOf("extension")[0].question).toBeTruthy(); // a missing clause always gets a question
  });
  it("drops 'clear, no limitation' when another condition was reported with it", () => {
    expect(rowsOf("rent_amount")[0]).toMatchObject({ signals: ["contradiction"], level: "high", quoteCheck: "verified" });
  });
  it("corrects a wrong page number from where the quote is in the file", () => {
    expect(rowsOf("lease_period")[0]).toMatchObject({ page: 1, quoteCheck: "page_corrected" });
    expect(rowsOf("repairs")[0]).toMatchObject({ page: 2, quoteCheck: "verified" });
  });
  it("does not show a quote that is not in the file as a verified finding", () => {
    expect(rowsOf("termination")[0]).toMatchObject({ status: "unverifiable", quoteCheck: "not_in_file", level: "medium", signals: ["unclear"] });
    expect(rowsOf("termination")[0].question).toBeTruthy();
    expect(report.checks.notInFile).toBe(2); // this row and the invented deposit detail
    expect(report.details.find((d) => d.field === "deposit")).toMatchObject({ value: null, quoteCheck: "not_in_file" });
  });
  it("does not accept 'unverifiable' for a quote the code read in the file (the future-date fault)", () => {
    const row = rowsOf("lease_period")[1];
    expect(row.status).toBe("found");
    expect(row.unverifiableReason).toBeNull();
    expect(report.checks.notes.some((n) => n.includes("לא ניתן לאימות") && n.includes("תקופת השכירות"))).toBe(true);
  });
  it("keeps 'unverifiable' when the reason is a missing attachment or a blank field", () => {
    expect(rowsOf("extra_payments")[0]).toMatchObject({ status: "unverifiable", unverifiableReason: "missing_attachment", quoteCheck: "verified" });
    expect(rowsOf("deposit_guarantees")[0]).toMatchObject({ status: "unverifiable", unverifiableReason: "blank_field", level: "medium" });
  });
  it("applies the precedence rule to mixed conditions", () => {
    expect(rowsOf("penalties")[0]).toMatchObject({ signals: ["unclear", "penalty"], level: "medium" });
    expect(rowsOf("return_condition")[0].level).toBe("low");
  });
  it("counts the rows per level and lists the questions once each", () => {
    expect(report.counts.low + report.counts.medium + report.counts.high).toBe(report.rows.length);
    const texts = report.questions.map((q) => q.text);
    expect(new Set(texts).size).toBe(texts.length);
    expect(texts.filter((t) => t.includes("3,500 או 3,800"))).toHaveLength(1); // the row and the contradiction asked the same
    expect(report.questions.map((q) => q.id)).toEqual(texts.map((_, i) => `q${i + 1}`));
  });
  it("lists what is missing, both contradictions with their two clauses, and that the analysis is partial", () => {
    expect(report.partial).toBe(true);
    expect(report.missing).toEqual(expect.arrayContaining(["תנאי יציאה מוקדמת: לא נמצא בחוזה", "סכום הפיקדון נשאר ריק", "נספח א' לא צורף"]));
    expect(report.missing.some((m) => m.startsWith("הניתוח חלקי"))).toBe(true);
    expect(report.contradictions).toHaveLength(2);
    expect(report.contradictions[0].first.quoteCheck).toBe("verified");
    expect(report.contradictions[0].second).toMatchObject({ page: 2, quoteCheck: "page_corrected" });
  });
  it("removes personal identifiers from the text", () => {
    expect(report.summary).not.toMatch(/111111118|054-1234567/);
    expect(report.summary).toContain("•••");
  });
  it("compares nothing when the file has no text the code can read", () => {
    const scanned = buildReport(CONTRACT_3_ANSWER, { fileName: "scan.pdf", analyzedAt: new Date(), pageCount: 2, pages: null });
    expect(scanned.textLayer).toBe(false);
    expect(scanned.rows.find((r) => r.topic === "termination")).toMatchObject({ status: "found", quoteCheck: "no_text_layer" });
    expect(scanned.checks.verified).toBe(0);
  });
});

describe("the Word report", () => {
  const files = unzipSync(buildReportDocx(report));
  const doc = strFromU8(files["word/document.xml"]);
  it("is a DOCX package with the fixed file name", () => {
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/styles.xml", "word/_rels/document.xml.rels"]));
    expect(reportFileName(report)).toBe("Lease_Analysis_contract-3-missing-contradicting_2026-12-22.docx");
    expect(reportFileName({ fileName: "חוזה שכירות: דירה/4.PDF", analyzedAt: "2026-12-22T23:30:00Z" })).toBe("Lease_Analysis_חוזה_שכירות_דירה_4_2026-12-23.docx");
  });
  it("is right-to-left, with the fixed sections and the seven table columns", () => {
    expect(doc).toContain("<w:bidiVisual/>");
    expect(doc).not.toMatch(/<w:p><w:pPr>(?!.*?<w:bidi\/>).*?<\/w:pPr>/);
    expect(doc).toContain('w:orient="landscape"');
    for (const title of ["דוח ניתוח חוזה שכירות", "שם קובץ החוזה שנבדק: ", "תאריך הניתוח: 22.12.2026", "1. סיכום פרטי החוזה", "2. טבלת הניתוח", "3. סיכום רמות תשומת הלב", "4. מידע חסר", "5. סתירות שהתגלו", "6. שאלות מרוכזות לבעל הדירה", "הניתוח חלקי"]) expect(doc).toContain(title);
    for (const col of ANALYSIS_COLUMNS) expect(doc).toContain(`>${col}<`);
    // a Latin file name is its own left-to-right run, so Word does not turn its punctuation around
    expect(doc).toMatch(/<w:szCs w:val="\d+"\/><\/w:rPr><w:t xml:space="preserve">contract-3-missing-contradicting\.pdf<\/w:t>/);
    expect(doc).toMatch(/<w:rtl\/><\/w:rPr><w:t xml:space="preserve">שם קובץ החוזה שנבדק: <\/w:t>/);
    expect(doc.split(DISCLAIMER_HE).length - 1).toBe(2);
  });
  it("colours the levels green, orange and red, and writes the fixed wordings", () => {
    for (const l of ["low", "medium", "high"] as const) expect(doc).toContain(`w:fill="${LEVEL_COLOR[l].fill}"`);
    expect(doc).toContain("לא נמצא בחוזה");
    expect(doc).toContain("לא נדרשת שאלה");
    expect(doc).toContain("לא ניתן לאימות");
    expect(doc).toContain("&quot;");
    expect(doc).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
  });
});
