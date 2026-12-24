/** Hebrew wording for technical values that reach the screen. The stored values stay as they are. */

import { fmtMoney } from "@/lib/utils";

export const PROVIDER_LABEL_HE: Record<string, string> = {
  mock_whatsapp: "וואטסאפ (דמו)",
  mock_gmail: "Gmail (דמו)",
  mac_whatsapp: "וואטסאפ דרך סוכן במק",
  make: "מיילים דרך Make",
  circles: "וואטסאפ דרך Circles",
  gmail: "Gmail",
  listings: "איתור דירות",
  listings_ai: "איתור דירות (AI)",
  listings_sheet: "איתור דירות (גיליון)",
  contracts: "ניתוח חוזה (AI)",
};

export const providerLabelHe = (provider: string) => PROVIDER_LABEL_HE[provider] ?? provider;

/**
 * Why a conversation was not linked to an apartment, in Hebrew.
 * Also translates notification bodies written before this wording existed ("<chat>: no contact matches …").
 */
export function linkReasonHe(text: string): string {
  return text
    .replace(/no contact matches (\S+)/, "אין דירה במעקב עם איש הקשר $1")
    .replace(/ambiguous: (\d+) candidates share (\S+)/, "$1 דירות במעקב חולקות את איש הקשר $2")
    .replace(/no phone\/email on conversation/, "אין בשיחה מספר טלפון או כתובת מייל")
    .replace(/matched contact (\S+)/, "זוהה איש הקשר $1")
    .replace(/explicit allowlist mapping/, "שויך לפי בחירתכם");
}

/** History line for a stored message: "התקבלה הודעה בוואטסאפ מדנה לוי" / "נשלחה הודעה בוואטסאפ". */
export function messageLogHe(direction: string, source: string, sender: string): string {
  const where = source === "whatsapp" ? "בוואטסאפ" : "במייל";
  return direction === "inbound" ? `התקבלה הודעה ${where} מאת ${sender}` : `נשלחה הודעה ${where}`;
}

/** The same wording for history lines written before it existed ("התקבלה הודעה (whatsapp) מ-דנה לוי"). */
export function historyLineHe(text: string): string {
  const old = text.match(/^(התקבלה|נשלחה) הודעה \((whatsapp|email)\) מ-(.+)$/);
  if (old) return messageLogHe(old[1] === "התקבלה" ? "inbound" : "outbound", old[2], old[3]);
  return text.replace(/^(שכר הדירה עודכן ל-)(\d+)/, (_, head: string, n: string) => `${head}${fmtMoney(Number(n))}`);
}
