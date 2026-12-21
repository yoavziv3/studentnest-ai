import { describe, expect, it, vi } from "vitest";
import { freshTestDb } from "./setup-db";

// Process 2's model step is replaced by a recording stand-in; everything else (route, rules, DB) is real.
const calls: { description: string; allowed: string[] }[] = [];
let answer: unknown = { question_keys: ["available_from"] };
vi.mock("@/lib/listings/outreach-model", () => ({
  outreachModel: () => async (description: string, allowed: string[]) => { calls.push({ description, allowed }); return answer; },
}));

freshTestDb();
const { prisma } = await import("@/lib/db");
const { addLeadToPipeline } = await import("@/lib/listings/intake");
const { newAgentKey, keyRef } = await import("@/lib/integrations/agent-key");
const { POST } = await import("@/app/api/integrations/listings/intake/route");

const USER = "user-demo";
const key = newAgentKey();
await prisma.connection.upsert({ where: { userId_provider: { userId: USER, provider: "listings" } }, update: { secretRef: await keyRef(key) }, create: { userId: USER, provider: "listings", secretRef: await keyRef(key) } });
const deliver = async (listing: object) => {
  const res = await POST(new Request("http://x/api/integrations/listings/intake", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ listing }) }));
  return { status: res.status, body: await res.json() };
};

// the package's run-1.json and run-2.json
const run1 = { source: "course-demo", source_url: "https://example.com/studentnest/demo-a", address: "רחוב בדיקה 21", city: "באר שבע", monthly_rent: 3100, rooms: 3, available_from: null, match_score: 80, description: "דירת שלושה חדרים בשכר דירה 3100 ש״ח לחודש. יש מקלט. הכניסה גמישה." };
const run2 = { source: "course-demo", source_url: "https://example.com/studentnest/demo-b", address: "רחוב בדיקה 28", city: "באר שבע", monthly_rent: 3700, rooms: 2, match_score: 79, description: "דירת שני חדרים, 3700 ש״ח בחודש." };

describe("process 2: outreach draft from a delivered listing", () => {
  it("score 80: asks the model only about missing facts and saves a draft", async () => {
    const r = await deliver(run1);
    expect(r.status).toBe(200);
    expect(r.body.outreach.status).toBe("draft_saved");
    expect(r.body.outreach.score).toBe(80);
    expect(r.body.outreach.draft).toBe("שלום, אני מתעניין/ת בדירה שפרסמת. מתי אפשר להיכנס לדירה?");
    expect(calls).toHaveLength(1);
    expect(calls[0].allowed).not.toContain("monthly_rent");
    expect(calls[0].allowed).not.toContain("rooms");
    expect(calls[0].allowed).toContain("available_from");
    const lead = await prisma.listingLead.findUniqueOrThrow({ where: { id: r.body.lead_id } });
    expect(JSON.parse(lead.details!).outreach.status).toBe("draft_saved");
  });

  it("re-delivery returns the stored record without calling the model again", async () => {
    const r = await deliver(run1);
    expect(r.body.created).toBe(false);
    expect(r.body.outreach.status).toBe("draft_saved");
    expect(calls).toHaveLength(1);
  });

  it("score 79 stops before the model", async () => {
    const r = await deliver(run2);
    expect(r.body.outreach).toMatchObject({ status: "below_threshold", score: 79 });
    expect(r.body.outreach.draft).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it("a missing or invalid score stops", async () => {
    for (const [i, match_score] of [undefined, "90", 101, -1].entries()) {
      const r = await deliver({ ...run1, source_url: `https://example.com/studentnest/bad-${i}`, address: `רחוב אחר ${i}`, match_score });
      expect(r.body.outreach.status).toBe("invalid_score");
    }
    expect(calls).toHaveLength(1);
  });

  it("the same normalized address in the account is sent to manual review, no draft", async () => {
    const r = await deliver({ ...run1, source_url: "https://example.com/studentnest/demo-a2", address: "רחוב  בדיקה, 21", city: null });
    expect(r.body.created).toBe(true);
    expect(r.body.outreach.status).toBe("address_review");
    expect(calls).toHaveLength(1);
  });

  it("invalid model output (unknown or duplicate keys) is recorded as a stop", async () => {
    for (const [i, a] of [{ question_keys: ["monthly_rent"] }, { question_keys: ["pets_allowed", "pets_allowed"] }, { question_keys: [], extra: 1 }, "not json"].entries()) {
      answer = a;
      const r = await deliver({ ...run1, source_url: `https://example.com/studentnest/m-${i}`, address: `רחוב מודל ${i}` });
      expect(r.body.outreach.status).toBe("invalid_model_output");
    }
  });

  it("an empty question list proposes a viewing", async () => {
    answer = { question_keys: [] };
    const r = await deliver({ ...run1, source_url: "https://example.com/studentnest/empty", address: "רחוב ריק 3" });
    expect(r.body.outreach.draft).toBe("שלום, אני מתעניין/ת בדירה שפרסמת. אפשר לתאם זמן לראות אותה?");
  });

  it("adding the listing to tracking copies the draft into the card's notes", async () => {
    const lead = await prisma.listingLead.findFirstOrThrow({ where: { userId: USER, sourceUrl: run1.source_url } });
    const r = await addLeadToPipeline(USER, lead.id);
    if (!("candidateId" in r)) throw new Error("not added");
    const cand = await prisma.candidate.findUniqueOrThrow({ where: { id: r.candidateId } });
    expect(cand.notes).toContain("טיוטת פנייה לאישור:\nשלום, אני מתעניין/ת בדירה שפרסמת. מתי אפשר להיכנס לדירה?");
  });
});
