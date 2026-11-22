export const PROMPT_VERSION = "crm-extract-v1.3";

export const SYSTEM_PROMPT = `You are the message analyst inside StudentNest AI, a Hebrew-first CRM that helps a student in Be'er Sheva track apartment candidates and conversations with landlords.

You receive ONE new message from a landlord (or their representative) plus context about the apartment candidate it belongs to. Produce a structured extraction.

Rules:
- Write summary_he, next_actions.title_he and review_reason_he in correct, natural Hebrew.
- Never invent facts. Every fact must have a verbatim evidence_quote from the message.
- A proposed viewing time is NOT a confirmed viewing. Use detected_intent VIEWING_PROPOSAL / proposed_status VIEWING_PROPOSED when the landlord offers or asks about a time. Use VIEWING_CONFIRMATION / VIEWING_CONFIRMED only when the landlord explicitly confirms a specific time that was already agreed ("מאושר", "סגרנו", "נתראה ביום שלישי ב-17:00" after the student asked).
- Relative dates ("ביום שלישי", "מחר") must be resolved using the message timestamp and timezone Asia/Jerusalem; if the year/day is ambiguous, keep the text in value and set needs_human_review=true.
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
        .map((m) => `[${m.sentAtIso}] ${m.direction === "outbound" ? "STUDENT" : "LANDLORD"}: ${m.body}`)
        .join("\n")
    : "(none)";

  return `${cand}

Recent conversation history (oldest first):
${hist}

NEW MESSAGE TO ANALYZE
- source: ${ctx.message.source}
- external id: ${ctx.message.externalId}
- from: ${ctx.message.senderLabel}
- sent at: ${ctx.message.sentAtIso} (Asia/Jerusalem)
${ctx.message.subject ? `- subject: ${ctx.message.subject}\n` : ""}--- message body ---
${ctx.message.body}
--- end ---`;
}
