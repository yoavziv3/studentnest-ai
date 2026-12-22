import type { LeadView } from "./view";
import type { Status } from "./outreach-rules";

/** Process 2 as the assistant page shows it: plain grouping and wording, no rules of its own. */

type StoppedStatus = Exclude<Status, "draft_saved">;

/** Why no draft was saved, in the words the listing cards already use. */
export const OUTREACH_REASON_HE: Record<StoppedStatus, string> = {
  invalid_score: "ציון ההתאמה חסר או אינו תקין.",
  below_threshold: "ציון ההתאמה נמוך מ־80.",
  address_review: "נמצאה כתובת דומה בחשבון. נדרשת בדיקה.",
  model_unavailable: "לא הוגדר מודל ליצירת טיוטות.",
  model_error: "התקבלה שגיאה בהפעלת המודל.",
  invalid_model_output: "תשובת המודל נכשלה בבדיקת התקינות.",
};

/** Which check stopped the listing. */
export const OUTREACH_STAGE_HE: Record<StoppedStatus, string> = {
  invalid_score: "בדיקת הציון, לפני המודל",
  below_threshold: "סף הציון, לפני המודל",
  address_review: "בדיקת כתובת כפולה",
  model_unavailable: "לפני המודל",
  model_error: "קריאה למודל",
  invalid_model_output: "בדיקת התשובה, אחרי המודל",
};

export type OutreachLead = LeadView & { outreach: NonNullable<LeadView["outreach"]> };

/** The text the student will send: their own wording when they edited the draft. */
export const draftText = (o: Pick<NonNullable<LeadView["outreach"]>, "draft" | "edited">): string => o.edited ?? o.draft ?? "";

export interface OutreachGroups {
  /** A draft is ready, not sent yet, and the listing was not dismissed; listings not yet tracked come first. */
  drafts: OutreachLead[];
  /** The student marked the message as sent; latest first. */
  sent: OutreachLead[];
  /** The code stopped the listing for a reason the student should look at. */
  held: OutreachLead[];
  /** Scored under the threshold: no draft is expected. */
  below: OutreachLead[];
}

export function groupOutreach(leads: LeadView[]): OutreachGroups {
  const withOutreach = leads.filter((l): l is OutreachLead => l.outreach != null && l.state !== "dismissed");
  const newest = (a: OutreachLead, b: OutreachLead) => b.outreach.at.localeCompare(a.outreach.at);
  const ready = withOutreach.filter((l) => l.outreach.status === "draft_saved" && Boolean(l.outreach.draft));
  const sent = ready.filter((l) => l.outreach.sentAt).sort((a, b) => b.outreach.sentAt!.localeCompare(a.outreach.sentAt!));
  const drafts = ready.filter((l) => !l.outreach.sentAt);
  drafts.sort((a, b) => Number(a.state === "added") - Number(b.state === "added") || newest(a, b));
  const below = withOutreach.filter((l) => l.outreach.status === "below_threshold").sort(newest);
  // a "draft_saved" record without text is a broken record, so it is shown with the stopped ones
  const held = withOutreach.filter((l) => !ready.includes(l) && !below.includes(l)).sort(newest);
  return { drafts, sent, held, below };
}

/** Opens a WhatsApp chat with the draft typed in; the student still presses send. Null without a valid phone. */
export function whatsappLink(e164: string | null, text: string): string | null {
  const digits = (e164 ?? "").replace(/\D/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;
}
