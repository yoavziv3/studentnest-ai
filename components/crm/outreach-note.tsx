import type { LeadView } from "@/lib/listings/view";

/** Process 2: the draft message to the landlord, or why no draft was saved. Sending stays manual. */
export function OutreachNote({ outreach }: { outreach: LeadView["outreach"] }) {
  if (!outreach) return null;
  return (
    <div className="mt-2 rounded-lg bg-ivory-100 p-2 text-xs">
      {outreach.draft ? (
        <><p className="font-semibold">טיוטת פנייה לאישור</p><p>{outreach.draft}</p></>
      ) : (
        <p>טיוטה לא נשמרה. {{
          invalid_score: "ציון ההתאמה חסר או אינו תקין.",
          below_threshold: "ציון ההתאמה נמוך מ־80.",
          address_review: "נמצאה כתובת דומה בחשבון. נדרשת בדיקה.",
          model_unavailable: "לא הוגדר מודל ליצירת טיוטות.",
          model_error: "התקבלה שגיאה בהפעלת המודל.",
          invalid_model_output: "תשובת המודל נכשלה בבדיקת התקינות.",
          draft_saved: "",
        }[outreach.status]}</p>
      )}
    </div>
  );
}
