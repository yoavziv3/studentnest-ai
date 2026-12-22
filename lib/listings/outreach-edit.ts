import type { ListingLead } from "@prisma/client";
import { prisma } from "@/lib/db";
import { changeStatus, logAudit } from "@/lib/crm/service";
import { addLeadToPipeline, type LeadDetails } from "./intake";
import type { Outreach } from "./outreach-rules";

/** What the student does with a process 2 draft: reword it, and say when it was sent. No model is involved. */

export const DRAFT_MAX_LENGTH = 1000;

type Failure = { error: string };

async function leadWithDraft(userId: string, leadId: string): Promise<Failure | { lead: ListingLead; details: LeadDetails; outreach: Outreach }> {
  const lead = await prisma.listingLead.findFirst({ where: { id: leadId, userId } });
  if (!lead) return { error: "המודעה לא נמצאה" };
  const details = JSON.parse(lead.details ?? "{}") as LeadDetails;
  if (details.outreach?.status !== "draft_saved" || !details.outreach.draft) return { error: "למודעה הזאת אין טיוטת פנייה" };
  if (lead.state === "dismissed") return { error: "המודעה סומנה כלא רלוונטית" };
  return { lead, details, outreach: details.outreach };
}

/** Saves the student's wording next to the original draft. The original wording, or an empty text, restores the original. */
export async function saveDraftText(userId: string, leadId: string, text: string): Promise<{ ok: true; edited: boolean } | Failure> {
  const found = await leadWithDraft(userId, leadId);
  if ("error" in found) return found;
  const { lead, details, outreach } = found;
  if (outreach.sentAt) return { error: "הפנייה כבר סומנה כנשלחה, ואי אפשר לערוך אותה" };
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (clean.length > DRAFT_MAX_LENGTH) return { error: `הטיוטה ארוכה מדי (עד ${DRAFT_MAX_LENGTH} תווים)` };
  const edited = clean !== "" && clean !== outreach.draft;
  const next = { ...outreach };
  if (edited) next.edited = clean;
  else delete next.edited;
  await prisma.listingLead.update({ where: { id: lead.id }, data: { details: JSON.stringify({ ...details, outreach: next }) } });
  return { ok: true, edited };
}

/**
 * The student says the message went out (or takes that back). Marking as sent puts the listing in tracking
 * and moves a card that had no contact yet to CONTACTED, the same step an outbound message read from
 * WhatsApp causes. Taking the mark back only clears it: the card and its status stay as they are.
 */
export async function setDraftSent(userId: string, leadId: string, sent: boolean): Promise<{ ok: true; candidateId: string | null } | Failure> {
  const found = await leadWithDraft(userId, leadId);
  if ("error" in found) return found;
  const { lead, details, outreach } = found;
  const next = { ...outreach };
  let candidateId = lead.candidateId;
  if (sent) {
    if (outreach.sentAt) return { ok: true, candidateId };
    const added = await addLeadToPipeline(userId, lead.id);
    if ("error" in added) return { error: added.error };
    candidateId = added.candidateId;
    const cand = await prisma.candidate.findFirst({ where: { id: candidateId, userId }, select: { status: true } });
    if (cand && (cand.status === "SAVED" || cand.status === "NEEDS_CONTACT")) {
      await changeStatus({ userId, candidateId, to: "CONTACTED", actor: "user", reason: "הפנייה הראשונה סומנה כנשלחה בעוזר האישי" });
    } else if (cand) {
      await logAudit(candidateId, "user", "outreach", "הפנייה הראשונה סומנה כנשלחה בעוזר האישי", { leadId: lead.id });
    }
    next.sentAt = new Date().toISOString();
  } else {
    if (!outreach.sentAt) return { ok: true, candidateId };
    delete next.sentAt;
    if (candidateId) await logAudit(candidateId, "user", "outreach", "בוטל הסימון שהפנייה הראשונה נשלחה", { leadId: lead.id });
  }
  // only `details` is written: the pipeline step above already set the lead's state and card
  await prisma.listingLead.update({ where: { id: lead.id }, data: { details: JSON.stringify({ ...details, outreach: next }) } });
  return { ok: true, candidateId };
}
