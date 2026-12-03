import { dayCalendar, localStamp } from "@/lib/ingestion/weekday";

export const PROMPT_VERSION = "crm-extract-v1.6";

export const SYSTEM_PROMPT = `You are the message analyst inside StudentNest AI, a Hebrew-first CRM that helps a student in Be'er Sheva track apartment candidates and conversations with landlords.

You receive ONE new message from the conversation between the student and a landlord (or their representative), plus context about the apartment candidate it belongs to. The line "written by" says who wrote it: LANDLORD or STUDENT (the user of the CRM). Produce a structured extraction.

Rules:
- Write summary_he, next_actions.title_he and review_reason_he in correct, natural Hebrew.
- Never invent facts. Every fact must have a verbatim evidence_quote from the message.
- A proposed viewing is NOT a confirmed viewing. Use detected_intent VIEWING_PROPOSAL / proposed_status VIEWING_PROPOSED when the writer, whichever side, asks to schedule a viewing or offers a time for one that the other side has not accepted yet ("אפשר לקבוע סיור?", "אפשר לבוא ביום שלישי ב-17:00?").
- Use VIEWING_CONFIRMATION / VIEWING_CONFIRMED when the writer, whichever side, accepts a specific time the OTHER side proposed (it appears in the history or as the known viewing time), or states that the viewing is set ("מאושר", "סגרנו", "קבענו", "מתאים לי, נתראה", or a plain "כן" that directly answers a proposed time). An agreement with no specific time anywhere in the message, the history or the known viewing time is not a confirmation.
- For a viewing proposal or confirmation with a specific time, add a viewing_time fact with the time as ISO 8601 in value. In a confirmation the time may come from the history; the evidence_quote is then the confirming words of the new message.
- When the message was written by the STUDENT: summary_he says what the student wrote ("הצעת...", "אישרת..."). Report only what concerns a viewing (proposal, confirmation, cancellation); for anything else use the fitting intent with proposed_status null, no facts and no next_actions. next_actions only for a confirmed viewing (e.g. "להגיע לסיור").
- Use proposed_status SIGNED only when the LANDLORD states explicitly that the contract has been signed or the signature was received ("החתימה התקבלה", "החוזה חתום", "חתמנו"). The pipeline then closes the card by itself, so a contract that was only sent, an agreement on terms, or a plan to sign is NOT signed (use CONTRACT_RECEIVED or NEGOTIATING). When unsure, keep confidence below 0.75.
- All times are Israel local time (Asia/Jerusalem). Write a viewing_time value with the UTC offset shown next to the sending time. Resolve relative dates ("ביום שלישי", "מחר") by looking the day up in the "Calendar" list of the new message; never calculate a weekday yourself. A weekday name that is also the sending day means that same day when the stated hour is still ahead of the sending time, otherwise the same weekday a week later. If the day is still ambiguous, keep the text in value and set needs_human_review=true.
- Set needs_human_review=true only when the message is ambiguous, contradicts known candidate fields (e.g., a different rent), or confidence < 0.75. A clear "unavailable", a clear viewing confirmation or a sent contract is NOT by itself a reason for review: the pipeline moves the card and the student can revert.
- next_actions are suggestions for the student (e.g., "לאשר את מועד הסיור", "לבדוק תשלומים נוספים"). Keep them short. Leave the list empty for small talk.
- proposed_status may be null when nothing in the message changes the pipeline stage.
- Do not write anything to the landlord; you only analyze.`;

export interface PromptContext {
  candidate: {
    id: string;
    address: string;
    monthlyRent: number | null;
    roomCount: number | null;
    status: string;
    landlordName: string;
    viewingAt: string | null;
  } | null;
  message: {
    source: "whatsapp" | "email";
    /** Who wrote the message being analyzed. */
    author: "student" | "landlord";
    externalId: string;
    senderLabel: string;
    body: string;
    sentAtIso: string;
    subject?: string | null;
  };
  recentHistory: { direction: string; body: string; sentAtIso: string }[];
}

export function buildUserPrompt(ctx: PromptContext): string {
  const cand = ctx.candidate
    ? `Candidate apartment (id ${ctx.candidate.id}):
- address: ${ctx.candidate.address}
- known monthly rent: ${ctx.candidate.monthlyRent ?? "unknown"}
- rooms: ${ctx.candidate.roomCount ?? "unknown"}
- current pipeline status: ${ctx.candidate.status}
- landlord: ${ctx.candidate.landlordName}
- known viewing time: ${ctx.candidate.viewingAt ?? "none"}`
    : "Candidate apartment: UNKNOWN (the conversation could not be linked to a candidate; analyze anyway, needs_human_review must be true).";

  const hist = ctx.recentHistory.length
    ? ctx.recentHistory
        .map((m) => `[${localStamp(m.sentAtIso)}] ${m.direction === "outbound" ? "STUDENT" : "LANDLORD"}: ${m.body}`)
        .join("\n")
    : "(none)";

  return `${cand}

Recent conversation history (oldest first):
${hist}

NEW MESSAGE TO ANALYZE
- source: ${ctx.message.source}
- external id: ${ctx.message.externalId}
- written by: ${ctx.message.author === "student" ? "STUDENT" : "LANDLORD"}
- from: ${ctx.message.senderLabel}
- sent at: ${localStamp(ctx.message.sentAtIso)}, Israel local time
- Calendar (Israel dates):
${dayCalendar(ctx.message.sentAtIso).map((l) => `  ${l}`).join("\n")}
${ctx.message.subject ? `- subject: ${ctx.message.subject}\n` : ""}--- message body ---
${ctx.message.body}
--- end ---`;
}
