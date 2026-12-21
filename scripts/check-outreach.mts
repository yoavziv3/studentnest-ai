import assert from "node:assert/strict";
// @ts-expect-error Node’s built-in TypeScript loader requires the source extension.
import { prepareOutreach } from "../lib/listings/outreach-rules.ts";

const clear = async () => false;
const fixture = {
  match_score: 80, monthly_rent: 3100, rooms: 3,
  description: "דירת שלושה חדרים, 3100 שקל לחודש.",
};
const results: unknown[] = [];
let calls = 0;
const choose = async () => {
  calls++;
  return { question_keys: ["available_from"] };
};
type Args = Parameters<typeof prepareOutreach>;
async function check(name: string, data: Args[0], conflict: Args[1], selector: Args[2], expected: string) {
  const result = await prepareOutreach(data, conflict, selector);
  assert.equal(result.status, expected);
  if (expected === "draft_saved") assert.match(result.draft ?? "", /מתי אפשר להיכנס/);
  else assert.equal(result.draft, undefined);
  results.push({ name, input: data, output: result });
}
await check("score_80", fixture, clear, choose, "draft_saved");
await check("score_79", { ...fixture, match_score: 79 }, clear, choose, "below_threshold");
await check("missing_score", { ...fixture, match_score: null }, clear, choose, "invalid_score");
await check("same_address", fixture, async () => true, choose, "address_review");
assert.equal(calls, 1);
await check("known_rent_question", fixture, clear,
  async () => ({ question_keys: ["monthly_rent"] }), "invalid_model_output");
await check("missing_api_key", fixture, clear, null, "model_unavailable");
let comparisons = 0;
await check("conflict_after_model", fixture, async () => ++comparisons === 2,
  choose, "address_review");
console.log(JSON.stringify({ scope: "local rules; simulated model, no HTTP or DB", results }, null, 2));
