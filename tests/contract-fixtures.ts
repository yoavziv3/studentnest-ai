import type { ModelOutput } from "@/lib/contracts/schema";

/**
 * A stand-in for the model's answer to fixtures/contracts/contract-3-missing-contradicting.pdf.
 * It carries the faults the code is expected to catch: a wrong page number, a quote that is not in the
 * file, a topic left out, a condition that cannot hold together with another, a future date marked as
 * unverifiable, and personal identifiers in free text.
 */
export const CONTRACT_3_ANSWER: ModelOutput = {
  readable: true,
  unreadable_reason: "",
  is_lease_contract: true,
  partial: true,
  partial_reason: "מספור העמודים מדלג מעמוד 1 לעמוד 3, והסעיפים מדלגים מסעיף 5 לסעיף 9.",
  summary: "חוזה לשכירת דירת 2 חדרים בבאר שבע. בחוזה מופיעים שני סכומים שונים לדמי השכירות, ותקופת השכירות אינה תואמת לתאריכים. לפרטים: 054-1234567, ת\"ז 111111118.",
  details: [
    { field: "property_address", value: "רחוב הניסיון 5, באר שבע", page: 1, quote: "המשכירה משכירה לשוכר דירת 2 חדרים ברחוב הניסיון 5, באר שבע" },
    { field: "monthly_rent", value: "3,500 ש\"ח או 3,800 ש\"ח (סתירה)", page: 1, quote: "דמי השכירות החודשיים הם 3,500 ש\"ח." },
    { field: "lease_start", value: "1 באוקטובר 2027", page: 1, quote: "השכירות תחל ביום 1 באוקטובר 2027" },
    { field: "lease_end", value: "31 ביולי 2028", page: 1, quote: "ותסתיים ביום 31 ביולי 2028" },
    { field: "lease_length", value: "12 חודשים", page: 1, quote: "תקופת השכירות היא 12 חודשים." },
    { field: "payment_day", value: "עד ה-10 בכל חודש", page: 2, quote: "לא יאוחר מה-10 בכל חודש" },
    { field: "payment_method", value: null, page: 0, quote: "" },
    { field: "deposit", value: "5,000 ש\"ח", page: 1, quote: "השוכר יפקיד פיקדון בסך 5,000 ש\"ח" },
    { field: "guarantees", value: null, page: 0, quote: "" },
    { field: "extension_option", value: null, page: 0, quote: "" },
  ],
  rows: [
    { topic: "rent_amount", status: "found", unverifiable_reason: null, section: "3.1", page: 1, quote: "דמי השכירות החודשיים הם 3,500 ש\"ח.", explanation: "שכר הדירה הוא 3,500 ש\"ח לחודש, אבל בסעיף אחר מופיע סכום אחר.", signals: ["clear_no_limit", "contradiction"], question: "מהו שכר הדירה הנכון, 3,500 או 3,800 ש\"ח?" },
    { topic: "lease_period", status: "found", unverifiable_reason: null, section: "2.1", page: 2, quote: "תקופת השכירות היא 12 חודשים.", explanation: "השכירות ל-12 חודשים, אך התאריכים מכסים 10 חודשים בלבד.", signals: ["contradiction"], question: "האם השכירות היא ל-12 חודשים או עד 31 ביולי 2028?" },
    { topic: "lease_period", status: "unverifiable", unverifiable_reason: "illegible_text", section: "2.2", page: 1, quote: "השכירות תחל ביום 1 באוקטובר 2027 ותסתיים ביום 31 ביולי 2028.", explanation: "התאריכים עתידיים ולכן לא ניתן לאמת אותם.", signals: ["unclear"], question: null },
    { topic: "payment_terms", status: "unclear", unverifiable_reason: null, section: "3.2", page: 1, quote: "דמי השכירות ישולמו מדי חודש.", explanation: "לא כתוב באיזה אמצעי משלמים.", signals: ["unclear"], question: "באיזה אמצעי תשלום משלמים את שכר הדירה?" },
    { topic: "extra_payments", status: "unverifiable", unverifiable_reason: "missing_attachment", section: "4.1", page: 1, quote: "השוכר ישלם את החשבונות השוטפים כמפורט בנספח א' להסכם זה.", explanation: "החשבונות מפורטים בנספח שלא צורף.", signals: ["unclear"], question: "אפשר לקבל את נספח א' עם פירוט החשבונות?" },
    { topic: "deposit_guarantees", status: "unverifiable", unverifiable_reason: "blank_field", section: "5.1", page: 1, quote: "השוכר יפקיד בידי המשכירה פיקדון בסך ________ ש\"ח.", explanation: "סכום הפיקדון נשאר ריק.", signals: ["unclear", "significant_payment"], question: "מהו סכום הפיקדון?" },
    { topic: "repairs", status: "unclear", unverifiable_reason: null, section: "9.1", page: 2, quote: "תיקונים במושכר יבוצעו בהתאם לנסיבות.", explanation: "לא ברור מי אחראי לתיקונים.", signals: ["unclear"], question: "מי אחראי לתיקונים ומי משלם עליהם?" },
    { topic: "early_exit", status: "not_found", unverifiable_reason: null, section: null, page: null, quote: null, explanation: "אין בחוזה סעיף על יציאה מוקדמת.", signals: ["missing", "exit_restriction"], question: "האם אפשר לסיים את השכירות מוקדם, ובאיזו הודעה מראש?" },
    // replacement_tenant is left out on purpose
    { topic: "penalties", status: "unclear", unverifiable_reason: null, section: "10.2", page: 2, quote: "איחור בתשלום יזכה את המשכירה בפיצוי כפי שייקבע על ידה.", explanation: "גובה הפיצוי על איחור אינו מוגדר.", signals: ["penalty", "unclear"], question: "מהו גובה הפיצוי על איחור בתשלום?" },
    { topic: "extension", status: "not_found", unverifiable_reason: null, section: null, page: null, quote: null, explanation: "אין התייחסות להארכה.", signals: ["missing"], question: null },
    { topic: "termination", status: "found", unverifiable_reason: null, section: "11.1", page: 2, quote: "כל צד רשאי לבטל את החוזה בהודעה מוקדמת של 30 יום.", explanation: "כל צד יכול לבטל בהודעה של 30 יום.", signals: ["clear_no_limit"], question: null },
    { topic: "rent_increase", status: "not_found", unverifiable_reason: null, section: null, page: null, quote: null, explanation: "אין סעיף על העלאת שכר הדירה.", signals: ["missing"], question: "האם שכר הדירה עשוי לעלות במהלך השכירות?" },
    { topic: "obligations", status: "found", unverifiable_reason: null, section: "12.1", page: 2, quote: "השוכר מתחייב להשתמש במושכר למגורים בלבד ולשמור עליו.", explanation: "השוכר מתחייב לגור בדירה ולשמור עליה.", signals: ["clear_no_limit"], question: null },
    { topic: "landlord_entry", status: "not_found", unverifiable_reason: null, section: null, page: null, quote: null, explanation: "אין סעיף על כניסת המשכירה לדירה.", signals: ["missing"], question: "באילו תנאים המשכירה רשאית להיכנס לדירה?" },
    { topic: "return_condition", status: "found", unverifiable_reason: null, section: "13.1", page: 2, quote: "בסיום השכירות יפנה השוכר את המושכר.", explanation: "בסוף השכירות מפנים את הדירה. לא כתוב באיזה מצב.", signals: ["minor_clarification"], question: "באיזה מצב צריך להחזיר את הדירה?" },
  ],
  contradictions: [
    { topic: "rent_amount", first: { section: "3.1", page: 1, quote: "דמי השכירות החודשיים הם 3,500 ש\"ח." }, second: { section: "10.1", page: 1, quote: "השוכר ישלם למשכירה דמי שכירות בסך 3,800 ש\"ח לחודש" }, explanation: "שני סכומים שונים לדמי השכירות.", question: "מהו שכר הדירה הנכון, 3,500 או 3,800 ש\"ח?" },
    { topic: "lease_period", first: { section: "2.1", page: 1, quote: "תקופת השכירות היא 12 חודשים." }, second: { section: "2.2", page: 1, quote: "השכירות תחל ביום 1 באוקטובר 2027 ותסתיים ביום 31 ביולי 2028." }, explanation: "התקופה המוצהרת היא 12 חודשים, אך התאריכים מכסים 10 חודשים.", question: "מהי תקופת השכירות הנכונה?" },
  ],
  missing_details: ["סכום הפיקדון נשאר ריק", "נספח א' לא צורף"],
};

/** A model stand-in that returns a fixed answer and records that it was called. */
export function fixedModel(answer: unknown, over: { stopReason?: string } = {}) {
  const calls: { fileName: string; today: string; bytes: number }[] = [];
  const model = async (input: { pdfBase64: string; fileName: string; today: string }) => {
    calls.push({ fileName: input.fileName, today: input.today, bytes: input.pdfBase64.length });
    return { raw: typeof answer === "string" ? answer : JSON.stringify(answer), stopReason: over.stopReason ?? "end_turn", model: "test-model", inputTokens: 1000, outputTokens: 500 };
  };
  return { model, calls };
}
