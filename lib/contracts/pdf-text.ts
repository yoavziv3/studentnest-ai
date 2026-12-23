import { getDocumentProxy } from "unpdf";

/**
 * The text of each page, as the code reads it. It is used only to check the model's quotes and page
 * numbers; the model itself receives the PDF file.
 *
 * PDF text is stored in drawing order. In a right-to-left line that order is usually left to right,
 * so a plain dump gives "3,500 דמי השכירות הם" for a line that reads "דמי השכירות הם 3,500". The lines
 * are therefore rebuilt from the position of each piece: pieces on one baseline form a line, and a
 * line that is mostly Hebrew is read from the right.
 */
export type PdfText = { ok: true; pages: string[] } | { ok: false; reason: "encrypted" | "damaged" };

interface Piece { str: string; x: number; y: number; height: number }

const HEBREW = /[\u0590-\u05FF]/g;
const LATIN = /[A-Za-z]/g;

function pageText(pieces: Piece[]): string {
  const lines: Piece[][] = [];
  // top of the page first; pieces whose baselines are closer than half a text height share a line
  for (const p of [...pieces].sort((a, b) => b.y - a.y)) {
    const line = lines[lines.length - 1];
    const tolerance = Math.max(2, (p.height || 10) * 0.5);
    if (line && Math.abs(line[0].y - p.y) <= tolerance) line.push(p);
    else lines.push([p]);
  }
  return lines
    .map((line) => {
      const joined = line.map((p) => p.str).join("");
      const rtl = (joined.match(HEBREW)?.length ?? 0) >= (joined.match(LATIN)?.length ?? 0);
      return line.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x)).map((p) => p.str).join(" ").replace(/\s+/g, " ").trim();
    })
    .filter(Boolean)
    .join("\n");
}

export async function readPdfText(bytes: Uint8Array): Promise<PdfText> {
  try {
    // PDF.js takes ownership of the buffer it is given, so it gets a copy
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const pages: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const pieces: Piece[] = [];
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        pieces.push({ str: item.str, x: item.transform[4], y: item.transform[5], height: item.height });
      }
      pages.push(pageText(pieces));
    }
    return { ok: true, pages };
  } catch (e) {
    const name = (e as { name?: string })?.name ?? "";
    return { ok: false, reason: name === "PasswordException" ? "encrypted" : "damaged" };
  }
}
