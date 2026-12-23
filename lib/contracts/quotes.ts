/**
 * Checks that a quote the model gave really appears in the file, and on which page.
 * Pure text functions: no model, no database.
 */

const NIQQUD = /[\u0591-\u05C7]/g;
const NOT_WORD = /[^\p{L}\p{N}]+/gu;

/** Letters and digits only: spacing, punctuation, quote marks and vowel points never decide a match. */
export const compact = (s: string): string => s.normalize("NFKC").replace(NIQQUD, "").replace(NOT_WORD, "").toLowerCase();

const tokens = (s: string): string[] => s.normalize("NFKC").replace(NIQQUD, "").toLowerCase().split(NOT_WORD).filter(Boolean);
const hasDigit = (t: string) => /\p{N}/u.test(t);

/** A quote may skip text with "..." or "[...]": each part must then appear on its own. */
const parts = (quote: string): string[] => quote.split(/\[\s*(?:\.{3}|…)\s*\]|\.{3,}|…/).map((p) => p.trim()).filter((p) => compact(p).length >= 4);

/** Shorter than this (letters and digits) a quote proves nothing, so it is not accepted as verified. */
export const MIN_QUOTE_CHARS = 8;

/**
 * Fallback for files whose lines come out of the PDF in a different order than they read: the words of
 * the quote must sit close together on the page (a window a little longer than the quote), nine in ten
 * of them at least, and every number in the quote must be there exactly.
 */
function nearMatch(part: string, page: string): boolean {
  const want = tokens(part);
  if (want.length < 4) return false;
  const have = tokens(page);
  const size = want.length + 12;
  const needNumbers = want.filter(hasDigit);
  for (let start = 0; start < Math.max(1, have.length - want.length + 1); start++) {
    const pool = new Map<string, number>();
    for (const t of have.slice(start, start + size)) pool.set(t, (pool.get(t) ?? 0) + 1);
    let hits = 0;
    let numbersOk = true;
    for (const t of want) {
      const left = pool.get(t) ?? 0;
      if (left > 0) { hits++; pool.set(t, left - 1); }
      else if (needNumbers.includes(t)) numbersOk = false;
    }
    if (numbersOk && hits / want.length >= 0.9) return true;
  }
  return false;
}

function onPage(quoteParts: string[], page: string): boolean {
  const c = compact(page);
  return quoteParts.every((p) => c.includes(compact(p)) || nearMatch(p, page));
}

export interface QuoteLocation { found: boolean; page: number | null }

/**
 * Looks for the quote on the page the model named, then on every other page, then across two
 * neighbouring pages (a clause that continues over a page break). Pages are numbered from 1.
 */
export function locateQuote(quote: string, pages: string[], statedPage: number | null): QuoteLocation {
  const quoteParts = parts(quote);
  if (quoteParts.length === 0 || compact(quote).length < MIN_QUOTE_CHARS) return { found: false, page: null };
  const order = pages.map((_, i) => i + 1);
  if (statedPage && statedPage >= 1 && statedPage <= pages.length) order.sort((a, b) => Number(b === statedPage) - Number(a === statedPage));
  for (const n of order) if (onPage(quoteParts, pages[n - 1])) return { found: true, page: n };
  for (let n = 1; n < pages.length; n++) if (onPage(quoteParts, `${pages[n - 1]}\n${pages[n]}`)) return { found: true, page: n };
  return { found: false, page: null };
}

/** Personal identifiers that the analysis does not need: ID numbers, phone numbers and e-mail addresses. */
export function maskPersonal(s: string): string {
  return s
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "•••")
    .replace(/(?<![\d,.])(?:\+?972[-\s]?|0)\d{1,2}[-\s]?\d{3}[-\s]?\d{4}(?!\d)/g, "•••")
    .replace(/(?<![\d,.])\d{8,9}(?![\d,.]\d|\d)/g, "•••");
}

/**
 * Puts punctuation back where it is read. Text taken out of a right-to-left PDF often has its brackets
 * turned around and a hyphen or full stop on the wrong side of a number: ")שלושת אלפים(", "ב1- בכל",
 * "ב,8%- ובנוסף", "באוגוסט .2028". Words and numbers are not touched, so the check against the file is unaffected.
 */
export function tidyQuote(s: string): string {
  let depth = 0;
  let mirrored = false;
  for (const ch of s) {
    if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) { mirrored = true; break; }
  }
  const brackets = mirrored ? s.replace(/[()]/g, (c) => (c === "(" ? ")" : "(")) : s;
  return brackets
    .replace(/([\u05D0-\u05EA])([.,]?)(\d+%?)-(?=\s)/g, "$1-$3$2")
    .replace(/(^|\s)\.(\d+)(?=$|[\s"”׳״'])/g, "$1$2.");
}
