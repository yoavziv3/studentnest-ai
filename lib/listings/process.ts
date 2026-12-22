import { prisma } from "@/lib/db";
import { withinLimit } from "@/lib/auth/limits";
import { extractListing, missingRequired, type CallModel, type Correction, type Extracted } from "@/lib/listings/extract";
import { intakeListing } from "@/lib/listings/intake";
import type { AlertResult } from "@/lib/listings/score";

/**
 * Process 1 — apartment discovery, run inside the site (same flow as the Make scenario "POC BGU YMM"):
 *   1. a listing's free text arrives (pasted on the search page, or POSTed to the webhook)
 *   2. the model extracts the stated facts                          (lib/listings/extract.ts)
 *   3. code drops values the text does not support                  (groundExtraction)
 *   4. validation: address, rent, rooms, description and phone are required
 *   5. duplicate check by address|phone; a known listing stops here
 *   6. the new listing is stored as a lead                          (intakeListing)
 *   7. the match score is computed in code from the preferences     (lib/listings/match.ts)
 *   8. a score at or above the threshold raises an alert            (lib/listings/score.ts)
 * Every run is logged (IngestionRun, provider "listings_ai") with each step's outcome.
 */
export const LISTING_TEXT_MAX = 6000;

export type ProcessOutcome =
  | { status: "created"; leadId: string; score: number | null; alert: AlertResult | null; listing: Extracted; corrections: Correction[]; runId: string }
  | { status: "duplicate"; leadId: string; listing: Extracted; corrections: Correction[]; runId: string }
  | { status: "invalid"; missing: string[]; listing: Extracted; corrections: Correction[]; runId: string }
  | { status: "error"; error: string; runId: string | null };

interface Step { step: string; ok: boolean; note?: string }

/** How many listings one account may send to the model in 24 hours. */
export const LISTINGS_PER_DAY = 100;

export async function processListingText(
  userId: string,
  input: { text: string; source?: string | null; sourceUrl?: string | null },
  opts: { trigger: "manual" | "webhook" | "test"; callModel?: CallModel; fetchImpl?: typeof fetch; skipOutreach?: boolean },
): Promise<ProcessOutcome> {
  const t0 = Date.now();
  const text = (input.text ?? "").trim();
  if (text.length < 20) return { status: "error", error: "טקסט המודעה קצר מדי", runId: null };
  if (text.length > LISTING_TEXT_MAX) return { status: "error", error: `טקסט המודעה ארוך מדי (עד ${LISTING_TEXT_MAX} תווים)`, runId: null };

  // Each listing is a paid model call, so one account gets a ceiling per minute and per day.
  if (!opts.callModel) {
    if (!(await withinLimit("AI_LIMITER", `listing:${userId}`))) return { status: "error", error: "יותר מדי מודעות בדקה אחת. נסו שוב בעוד דקה.", runId: null };
    const today = await prisma.ingestionRun.count({ where: { userId, provider: "listings_ai", startedAt: { gte: new Date(Date.now() - 86400_000) } } });
    if (today >= LISTINGS_PER_DAY) return { status: "error", error: `הגעתם למכסה של ${LISTINGS_PER_DAY} מודעות ב-24 שעות. אפשר להמשיך מחר.`, runId: null };
  }

  const steps: Step[] = [{ step: "received", ok: true, note: `${text.length} תווים` }];
  const run = await prisma.ingestionRun.create({ data: { userId, provider: "listings_ai", trigger: opts.trigger, mode: opts.callModel ? "test" : "live", inputCount: 1 } });
  const finish = async (out: ProcessOutcome, extra: { output?: number; skipped?: number; failure?: string; tokens?: { in?: number; out?: number } } = {}) => {
    await prisma.ingestionRun.update({
      where: { id: run.id },
      data: {
        endedAt: new Date(), latencyMs: Date.now() - t0, outputCount: extra.output ?? 0, skippedCount: extra.skipped ?? 0,
        failures: extra.failure ? JSON.stringify([extra.failure]) : null,
        log: JSON.stringify({ steps, ...(extra.tokens ? { tokens: extra.tokens } : {}) }),
      },
    });
    return out;
  };

  const x = await extractListing(text, { callModel: opts.callModel, sourceUrl: input.sourceUrl ?? null });
  if (!x.ok) { steps.push({ step: "extract", ok: false, note: x.error }); return finish({ status: "error", error: x.error, runId: run.id }, { failure: x.error }); }
  steps.push({ step: "extract", ok: true, note: `${x.model} · ${x.latencyMs}ms` });
  steps.push({ step: "ground", ok: x.corrections.length === 0, note: x.corrections.length ? x.corrections.map((c) => `${c.field}: ${c.reason}`).join("; ") : "כל הערכים נמצאו בטקסט" });
  const listing: Extracted = { ...x.listing, source: input.source?.trim() || x.listing.source };
  const tokens = { in: x.inputTokens, out: x.outputTokens };

  const missing = missingRequired(listing);
  if (missing.length) {
    steps.push({ step: "validate", ok: false, note: `חסר: ${missing.join(", ")}` });
    return finish({ status: "invalid", missing, listing, corrections: x.corrections, runId: run.id }, { skipped: 1, tokens });
  }
  steps.push({ step: "validate", ok: true });

  const r = await intakeListing(userId, listing, { alert: true, fetchImpl: opts.fetchImpl, outreach: !opts.skipOutreach, outreachScore: "site" });
  if (!r.ok) {
    const note = r.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
    steps.push({ step: "store", ok: false, note });
    return finish({ status: "error", error: `המודעה לא נשמרה: ${note}`, runId: run.id }, { failure: note, tokens });
  }
  if (!r.created) {
    steps.push({ step: "dedupe", ok: true, note: "מודעה קיימת, לא נשמרה שוב" });
    return finish({ status: "duplicate", leadId: r.leadId, listing, corrections: x.corrections, runId: run.id }, { skipped: 1, tokens });
  }
  steps.push({ step: "dedupe", ok: true, note: "מודעה חדשה" }, { step: "store", ok: true, note: r.leadId });
  steps.push({ step: "score", ok: true, note: r.score == null ? "אין העדפות חיפוש, לא חושב ציון" : `${r.score}/100` });
  if (r.outreach) steps.push({ step: "outreach", ok: r.outreach.status === "draft_saved", note: r.outreach.status });
  steps.push({ step: "alert", ok: r.alert?.email !== "failed", note: r.alert ? `התראה באתר; מייל: ${r.alert.email}${r.alert.error ? ` (${r.alert.error})` : ""}` : "מתחת לסף, ללא התראה" });
  return finish({ status: "created", leadId: r.leadId, score: r.score ?? null, alert: r.alert ?? null, listing, corrections: x.corrections, runId: run.id }, { output: 1, tokens });
}
