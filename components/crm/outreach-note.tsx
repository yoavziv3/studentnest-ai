import type { LeadView } from "@/lib/listings/view";
import { draftText, OUTREACH_REASON_HE } from "@/lib/listings/outreach-view";

/** Process 2: the draft message to the landlord, or why no draft was saved. Sending stays manual. */
export function OutreachNote({ outreach }: { outreach: LeadView["outreach"] }) {
  if (!outreach) return null;
  return (
    <div className="mt-2 rounded-lg bg-ivory-100 p-2 text-xs">
      {outreach.draft ? (
        <><p className="font-semibold">{outreach.sentAt ? "הפנייה נשלחה" : "טיוטת פנייה לאישור"}</p><p className="whitespace-pre-wrap">{draftText(outreach)}</p></>
      ) : (
        <p>טיוטה לא נשמרה. {outreach.status === "draft_saved" ? "" : OUTREACH_REASON_HE[outreach.status]}</p>
      )}
    </div>
  );
}
