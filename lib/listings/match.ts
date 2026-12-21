import { z } from "zod";

/**
 * Process 1 — the match score. Fixed rules, computed in code (the model only extracts facts), exactly as
 * in the discovery scenario: 50 points for the budget, 30 for the rooms, 20 for the distance. A listing
 * that does not state a value gets no points for it (an unknown rent is not "within budget").
 */
export const MATCH_POINTS = { budget: 50, rooms: 30, distance: 20 } as const;
export const DEFAULT_ALERT_THRESHOLD = 80;

export const PreferenceSchema = z.object({
  maxRent: z.coerce.number().int().min(500).max(20000),
  desiredRooms: z.coerce.number().min(1).max(10).multipleOf(0.5),
  maxDistanceMinutes: z.coerce.number().int().min(1).max(120),
  alertThreshold: z.coerce.number().int().min(0).max(100).default(DEFAULT_ALERT_THRESHOLD),
  alertEmail: z.string().trim().email().max(200).nullable().optional().or(z.literal("").transform(() => null)),
});
export type Preferences = z.infer<typeof PreferenceSchema>;

export interface MatchInput { monthlyRent: number | null; roomCount: number | null; distanceMinutes: number | null }
export interface MatchDetail { budget: number; rooms: number; distance: number }
export interface MatchResult { score: number; detail: MatchDetail }

export function matchScore(l: MatchInput, p: Pick<Preferences, "maxRent" | "desiredRooms" | "maxDistanceMinutes">): MatchResult {
  const detail: MatchDetail = {
    budget: l.monthlyRent != null && l.monthlyRent > 0 && l.monthlyRent <= p.maxRent ? MATCH_POINTS.budget : 0,
    rooms: l.roomCount != null && l.roomCount >= p.desiredRooms ? MATCH_POINTS.rooms : 0,
    distance: l.distanceMinutes != null && l.distanceMinutes >= 0 && l.distanceMinutes <= p.maxDistanceMinutes ? MATCH_POINTS.distance : 0,
  };
  const score = detail.budget + detail.rooms + detail.distance;
  // the scenario's own check after the computation: a score outside 0–100 is never stored
  if (!Number.isInteger(score) || score < 0 || score > 100) throw new Error(`match score out of range: ${score}`);
  return { score, detail };
}

export const MATCH_LABELS_HE: Record<keyof MatchDetail, string> = { budget: "בתקציב", rooms: "מספר חדרים", distance: "מרחק מהאוניברסיטה" };
