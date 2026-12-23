import { strToU8, zipSync } from "fflate";
import { formatInTimeZone } from "date-fns-tz";
import type { ContractReport } from "./schema";
import { DETAIL_HE, DISCLAIMER_HE, LEVELS, LEVEL_COLOR, LEVEL_HE, NO_QUESTION_HE, PRECEDENCE, TOPIC_HE, type Level } from "./topics";
import { checksLineHe, dash, detailValueHe, quoteCellHe, quoteNoteHe } from "./view";

/**
 * The Word report of process 4, written directly as WordprocessingML: a right-to-left, landscape A4
 * document with the fixed sections of the instruction file. Built by code from the stored report, so
 * every run has the same structure and styling.
 */

const TZ = process.env.APP_TIMEZONE || "Asia/Jerusalem";
const FONT = "Arial";
const PAGE_W = 16838; // A4 landscape, in twentieths of a point
const PAGE_H = 11906;
const MARGIN = 720;
const CONTENT_W = PAGE_W - 2 * MARGIN;

const esc = (s: string) => s.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

interface RunStyle { bold?: boolean; size?: number; color?: string }
/**
 * A stretch of Latin text (a file name, a model id) with the punctuation inside it. Word orders the
 * punctuation of a right-to-left run from the right, which would turn "a-b.pdf" around, so such a
 * stretch is written as a left-to-right run. Numbers stay in the Hebrew run, where Word keeps them whole.
 */
const LATIN = /[0-9_\-./]*[A-Za-z](?:[A-Za-z0-9 _\-./:@+']*[A-Za-z0-9])?/g;

/** `size` is in points. */
function run(text: string, o: RunStyle = {}): string {
  const half = Math.round((o.size ?? 11) * 2);
  const one = (t: string, rtl: boolean) => `<w:r><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/>${o.bold ? "<w:b/><w:bCs/>" : ""}${o.color ? `<w:color w:val="${o.color}"/>` : ""}<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>${rtl ? "<w:rtl/>" : ""}</w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  let out = "";
  let at = 0;
  for (const m of text.matchAll(LATIN)) {
    if (m.index > at) out += one(text.slice(at, m.index), true);
    out += one(m[0], false);
    at = m.index + m[0].length;
  }
  if (at < text.length || text === "") out += one(text.slice(at), true);
  return out;
}

interface ParaStyle extends RunStyle { center?: boolean; fill?: string; before?: number; after?: number; keepNext?: boolean }
function para(text: string | string[], o: ParaStyle = {}): string {
  const runs = (Array.isArray(text) ? text : [text]).map((t, i, all) => run(t, o) + (i < all.length - 1 ? "<w:r><w:br/></w:r>" : "")).join("");
  return `<w:p><w:pPr>${o.keepNext ? "<w:keepNext/>" : ""}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ""}<w:bidi/><w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 80}"/>${o.center ? '<w:jc w:val="center"/>' : ""}</w:pPr>${runs}</w:p>`;
}

const heading = (text: string) => para(text, { bold: true, size: 14, color: "1F4E3D", before: 280, after: 120, keepNext: true });

interface Cell { text: string | string[]; width: number; fill?: string; bold?: boolean; color?: string; center?: boolean; size?: number }
function cell(c: Cell): string {
  return `<w:tc><w:tcPr><w:tcW w:w="${c.width}" w:type="dxa"/>${c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : ""}</w:tcPr>${para(c.text, { size: c.size ?? 9, bold: c.bold, color: c.color, center: c.center, after: 40 })}</w:tc>`;
}

const BORDER = (side: string) => `<w:${side} w:val="single" w:sz="6" w:space="0" w:color="7F7F7F"/>`;
function table(widths: number[], header: string[] | null, rows: Cell[][]): string {
  const total = widths.reduce((a, b) => a + b, 0);
  const head = header
    ? `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${header.map((h, i) => cell({ text: h, width: widths[i], fill: "D9E2DC", bold: true, center: true })).join("")}</w:tr>`
    : "";
  const body = rows.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map(cell).join("")}</w:tr>`).join("");
  return `<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(BORDER).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${head}${body}</w:tbl>`;
}

const levelCell = (level: Level, width: number, text = LEVEL_HE[level]): Cell => ({ text, width, fill: LEVEL_COLOR[level].fill, color: LEVEL_COLOR[level].text, bold: true, center: true });

/** `Lease_Analysis_[input file name]_[date].docx`, as the instruction file sets it. */
export function reportFileName(report: Pick<ContractReport, "fileName" | "analyzedAt">): string {
  const base = report.fileName.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|\u0000-\u001F]+/g, " ").replace(/\s+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "contract";
  return `Lease_Analysis_${base}_${formatInTimeZone(new Date(report.analyzedAt), TZ, "yyyy-MM-dd")}.docx`;
}

export const ANALYSIS_COLUMNS = ["נושא", "מספר סעיף", "מספר עמוד", "ציטוט מהחוזה", "הסבר בשפה פשוטה", "רמת תשומת לב", "שאלה לבעל הדירה"];
const ANALYSIS_WIDTHS = [1850, 950, 800, 4150, 3600, 1150, 2898];

function documentXml(r: ContractReport): string {
  const date = formatInTimeZone(new Date(r.analyzedAt), TZ, "dd.MM.yyyy");
  const body: string[] = [];

  body.push(para("דוח ניתוח חוזה שכירות", { bold: true, size: 20, color: "1F4E3D", center: true, after: 160 }));
  body.push(para(`שם קובץ החוזה שנבדק: ${r.fileName}`, { size: 11 }));
  body.push(para(`תאריך הניתוח: ${date}`, { size: 11 }));
  body.push(para(`מספר העמודים בקובץ: ${r.pageCount}`, { size: 11, after: 160 }));
  body.push(para(DISCLAIMER_HE, { bold: true, size: 11, fill: "FFF2CC", after: 160 }));
  if (r.partial) body.push(para(`הניתוח חלקי: ${r.partialReason ?? "נראה שחסר עמוד או חלק מהחוזה."}`, { bold: true, size: 11, fill: "FFD9A0", after: 160 }));

  body.push(heading("1. סיכום פרטי החוזה"));
  body.push(para(r.summary || "לא התקבל סיכום.", { size: 11, after: 160 }));
  body.push(table([3600, 9400, 2398], ["פרט", "מה כתוב בחוזה", "מספר עמוד"], r.details.map((d) => [
    { text: DETAIL_HE[d.field], width: 3600, bold: true, size: 10 },
    { text: detailValueHe(d), width: 9400, size: 10 },
    { text: dash(d.page), width: 2398, center: true, size: 10 },
  ])));

  body.push(heading("2. טבלת הניתוח"));
  body.push(table(ANALYSIS_WIDTHS, ANALYSIS_COLUMNS, r.rows.map((row) => {
    const note = quoteNoteHe(row.quoteCheck);
    return [
      { text: TOPIC_HE[row.topic], width: ANALYSIS_WIDTHS[0], bold: true },
      { text: dash(row.section), width: ANALYSIS_WIDTHS[1], center: true },
      { text: dash(row.page), width: ANALYSIS_WIDTHS[2], center: true },
      { text: note ? [quoteCellHe(row), `[${note}]`] : quoteCellHe(row), width: ANALYSIS_WIDTHS[3] },
      { text: row.explanation, width: ANALYSIS_WIDTHS[4] },
      levelCell(row.level, ANALYSIS_WIDTHS[5]),
      { text: row.question ?? NO_QUESTION_HE, width: ANALYSIS_WIDTHS[6] },
    ];
  })));

  body.push(heading("3. סיכום רמות תשומת הלב"));
  const third = Math.floor(CONTENT_W / 3);
  body.push(table([third, third, CONTENT_W - 2 * third], null, [[...LEVELS].reverse().map((l, i) => ({ ...levelCell(l, i === 2 ? CONTENT_W - 2 * third : third, `${LEVEL_HE[l]}: ${r.counts[l]}`), size: 12 }))]));
  body.push(para(`סך הכול ${r.rows.length} שורות ב-15 נושאי הבדיקה. כאשר בשורה מתקיימים תנאים מכמה רמות, נבחרת הרמה ${PRECEDENCE === "lowest" ? "הנמוכה" : "הגבוהה"} ביותר. הסיווג נועד לתעדף נושאים לבדיקה ואינו הערכת סיכון משפטית מקצועית.`, { size: 10, before: 100 }));

  body.push(heading("4. מידע חסר"));
  if (r.missing.length) r.missing.forEach((m) => body.push(para(`• ${m}`, { size: 11 })));
  else body.push(para("לא זוהה מידע חסר.", { size: 11 }));

  body.push(heading("5. סתירות שהתגלו"));
  if (r.contradictions.length) {
    r.contradictions.forEach((c, i) => {
      const side = (label: string, x: typeof c.first) => `${label}: סעיף ${dash(x.section)}, עמוד ${dash(x.page)}: ${x.quote ? `"${x.quote}"` : "אין ציטוט"}${quoteNoteHe(x.quoteCheck) ? ` [${quoteNoteHe(x.quoteCheck)}]` : ""}`;
      body.push(para(`${i + 1}. ${TOPIC_HE[c.topic]}: ${c.explanation}`, { size: 11, bold: true }));
      body.push(para([side("סעיף ראשון", c.first), side("סעיף שני", c.second), "הסתירה מועברת לבדיקה אנושית."], { size: 10, after: 140 }));
    });
  } else body.push(para("לא התגלו סתירות.", { size: 11 }));

  body.push(heading("6. שאלות מרוכזות לבעל הדירה"));
  if (r.questions.length) r.questions.forEach((q, i) => body.push(para(`${i + 1}. ${q.text}`, { size: 11 })));
  else body.push(para("לא נדרשות שאלות.", { size: 11 }));

  body.push(heading("7. בקרת איכות"));
  body.push(para(checksLineHe(r), { size: 10 }));
  r.checks.notes.forEach((n) => body.push(para(`• ${n}`, { size: 10 })));

  body.push(para(DISCLAIMER_HE, { bold: true, size: 11, fill: "FFF2CC", before: 280 }));

  const sect = `<w:sectPr><w:pgSz w:w="${PAGE_W}" w:h="${PAGE_H}" w:orient="landscape"/><w:pgMar w:top="${MARGIN}" w:right="${MARGIN}" w:bottom="${MARGIN}" w:left="${MARGIN}" w:header="360" w:footer="360" w:gutter="0"/><w:bidi/></w:sectPr>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join("")}${sect}</w:body></w:document>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
const SETTINGS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:themeFontLang w:val="en-US" w:bidi="he-IL"/></w:settings>`;

export function buildReportDocx(report: ContractReport): Uint8Array {
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>דוח ניתוח חוזה שכירות</dc:title><dc:creator>StudentNest AI</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date(report.analyzedAt).toISOString().replace(/\.\d+Z$/, "Z")}</dcterms:created></cp:coreProperties>`;
  return zipSync({
    "[Content_Types].xml": strToU8(CONTENT_TYPES),
    "_rels/.rels": strToU8(ROOT_RELS),
    "docProps/core.xml": strToU8(core),
    "word/document.xml": strToU8(documentXml(report)),
    "word/styles.xml": strToU8(STYLES),
    "word/settings.xml": strToU8(SETTINGS),
    "word/_rels/document.xml.rels": strToU8(DOC_RELS),
  }, { level: 6 });
}
