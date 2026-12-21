import { prisma } from "@/lib/db";
import { notify } from "@/lib/crm/service";
import type { LeadDetails } from "@/lib/listings/intake";
import { matchScore, type MatchResult, type Preferences } from "@/lib/listings/match";

/** Process 1, steps 6–8: score a stored lead against the student's preferences, and alert on a strong match. */

export async function getPreferences(userId: string): Promise<Preferences | null> {
  const p = await prisma.searchPreference.findUnique({ where: { userId } });
  return p ? { maxRent: p.maxRent, desiredRooms: p.desiredRooms, maxDistanceMinutes: p.maxDistanceMinutes, alertThreshold: p.alertThreshold, alertEmail: p.alertEmail } : null;
}

type LeadForScore = { id: string; monthlyRent: number | null; roomCount: number | null; details: string | null };
const minutesOf = (l: LeadForScore) => (JSON.parse(l.details ?? "{}") as LeadDetails).distance_to_university_minutes ?? null;

/** Stores the score on the lead. Without saved preferences the score stays empty (null), never a guess. */
export async function scoreLead(lead: LeadForScore, prefs: Preferences | null): Promise<MatchResult | null> {
  const r = prefs ? matchScore({ monthlyRent: lead.monthlyRent, roomCount: lead.roomCount, distanceMinutes: minutesOf(lead) }, prefs) : null;
  await prisma.listingLead.update({ where: { id: lead.id }, data: { matchScore: r?.score ?? null, matchDetail: r ? JSON.stringify(r.detail) : null } });
  return r;
}

/** After the preferences change every lead is scored again (no alerts: these listings are not new). */
export async function rescoreAll(userId: string): Promise<number> {
  const prefs = await getPreferences(userId);
  const leads = await prisma.listingLead.findMany({ where: { userId }, select: { id: true, monthlyRent: true, roomCount: true, details: true } });
  for (const l of leads) await scoreLead(l, prefs);
  return leads.length;
}

export type AlertResult = { notified: boolean; email: "sent" | "not_configured" | "failed" | "skipped"; error?: string };

/** Alert text, the same content as the scenario's e-mail. */
export function alertEmailHtml(l: { address: string; monthlyRent: number | null; roomCount: number | null; distanceMinutes: number | null }, score: number): string {
  const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.8">
<h2>🏠 נמצאה דירה שעשויה להתאים לך!</h2>
<p>היי! StudentNest מצא עבורך דירה חדשה.</p>
<p><strong>📍 כתובת:</strong> ${esc(l.address)}</p>
<p><strong>💰 שכר דירה:</strong> ${esc(l.monthlyRent ?? "לא צוין")} ₪</p>
<p><strong>🚪 חדרים:</strong> ${esc(l.roomCount ?? "לא צוין")}</p>
<p><strong>🚶 מרחק מהאוניברסיטה:</strong> ${l.distanceMinutes != null ? `${esc(l.distanceMinutes)} דקות` : "לא צוין במודעה"}</p>
<p><strong>⭐ ציון התאמה:</strong> ${score}/100</p>
<p>שים לב: הנתונים חולצו ממודעת השכירות ולא אומתו באופן עצמאי.</p>
<p>בהצלחה בחיפוש!<br><strong>StudentNest</strong></p>
</div>`;
}

/**
 * A new lead at or above the threshold: an in-site notification always, and an e-mail when the student
 * gave an address and the site has a mail key (RESEND_API_KEY). A failed e-mail never blocks the lead.
 */
export async function alertIfMatch(userId: string, leadId: string, opts: { fetchImpl?: typeof fetch } = {}): Promise<AlertResult | null> {
  const [prefs, lead] = await Promise.all([getPreferences(userId), prisma.listingLead.findFirst({ where: { id: leadId, userId } })]);
  if (!prefs || !lead || lead.matchScore == null || lead.matchScore < prefs.alertThreshold) return null;
  const distanceMinutes = minutesOf(lead);
  const rent = lead.monthlyRent != null ? `₪${lead.monthlyRent.toLocaleString("he-IL")}` : "מחיר לא צוין";
  await notify(userId, `דירה מתאימה: ${lead.address} (${lead.matchScore}/100)`, `${rent} · ${lead.roomCount ?? "?"} חדרים`, `/discover#lead-${lead.id}`);
  const key = process.env.RESEND_API_KEY;
  if (!prefs.alertEmail) return { notified: true, email: "skipped" };
  if (!key) return { notified: true, email: "not_configured" };
  try {
    const res = await (opts.fetchImpl ?? fetch)("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.ALERT_FROM || "StudentNest <onboarding@resend.dev>",
        to: [prefs.alertEmail],
        subject: "נמצאה דירה שמתאימה לך!",
        html: alertEmailHtml({ address: lead.address, monthlyRent: lead.monthlyRent, roomCount: lead.roomCount, distanceMinutes }, lead.matchScore),
      }),
    });
    return res.ok ? { notified: true, email: "sent" } : { notified: true, email: "failed", error: `HTTP ${res.status}` };
  } catch (e) {
    return { notified: true, email: "failed", error: (e as Error).message.slice(0, 200) };
  }
}
