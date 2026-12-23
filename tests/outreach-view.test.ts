import { describe, expect, it } from "vitest";
import { draftText, groupOutreach, whatsappLink, OUTREACH_REASON_HE, OUTREACH_STAGE_HE } from "@/lib/listings/outreach-view";
import type { LeadView } from "@/lib/listings/view";
import type { Outreach, Status } from "@/lib/listings/outreach-rules";

const lead = (id: string, outreach: Outreach | undefined, state: LeadView["state"] = "new"): LeadView => ({
  id, outreach, state, candidateId: state === "added" ? `c-${id}` : null, shared: false, source: null, sourceUrl: null, address: `רחוב ${id}`, city: "באר שבע",
  monthlyRent: 2400, roomCount: 3, sqm: null, furnished: null, petsAllowed: null, shelter: null, brokerageFee: null, distanceMinutes: null,
  lat: null, lng: null, distanceKm: null, geoPending: false, contactName: null, contactPhone: null, phoneRecognized: false, tags: [],
  description: null, createdAt: "2026-12-01T10:00:00.000Z", matchScore: outreach?.score ?? null, matchDetail: null,
});
const o = (status: Status, at: string, extra: Partial<Outreach> = {}): Outreach => ({ status, at, score: 90, ...extra });

describe("groupOutreach", () => {
  it("splits drafts, stopped listings and listings under the threshold", () => {
    const g = groupOutreach([
      lead("a", o("draft_saved", "2026-12-01T10:00:00Z", { draft: "שלום" })),
      lead("b", o("address_review", "2026-12-02T10:00:00Z")),
      lead("c", o("below_threshold", "2026-12-03T10:00:00Z", { score: 50 })),
      lead("d", o("invalid_model_output", "2026-12-04T10:00:00Z")),
      lead("e", undefined),
    ]);
    expect(g.drafts.map((l) => l.id)).toEqual(["a"]);
    expect(g.held.map((l) => l.id)).toEqual(["d", "b"]);
    expect(g.below.map((l) => l.id)).toEqual(["c"]);
  });

  it("moves drafts marked as sent to their own group, latest sent first, and shows the student's wording", () => {
    const g = groupOutreach([
      lead("waiting", o("draft_saved", "2026-12-05T10:00:00Z", { draft: "x" })),
      lead("sent-early", o("draft_saved", "2026-12-06T10:00:00Z", { draft: "x", sentAt: "2026-12-07T08:00:00Z" }), "added"),
      lead("sent-late", o("draft_saved", "2026-12-01T10:00:00Z", { draft: "x", edited: "y", sentAt: "2026-12-08T08:00:00Z" }), "added"),
    ]);
    expect(g.drafts.map((l) => l.id)).toEqual(["waiting"]);
    expect(g.sent.map((l) => l.id)).toEqual(["sent-late", "sent-early"]);
    expect(g.held).toHaveLength(0);
    expect(draftText(g.sent[0].outreach)).toBe("y");
    expect(draftText(g.sent[1].outreach)).toBe("x");
  });

  it("leaves out dismissed listings", () => {
    const g = groupOutreach([lead("a", o("draft_saved", "2026-12-01T10:00:00Z", { draft: "שלום" }), "dismissed")]);
    expect(g.drafts).toHaveLength(0);
    expect(g.held).toHaveLength(0);
  });

  it("puts drafts that still wait before tracked ones, newest first inside each", () => {
    const g = groupOutreach([
      lead("old-new", o("draft_saved", "2026-12-01T10:00:00Z", { draft: "x" })),
      lead("tracked", o("draft_saved", "2026-12-05T10:00:00Z", { draft: "x" }), "added"),
      lead("fresh-new", o("draft_saved", "2026-12-03T10:00:00Z", { draft: "x" })),
    ]);
    expect(g.drafts.map((l) => l.id)).toEqual(["fresh-new", "old-new", "tracked"]);
  });

  it("treats a saved record without text as stopped, not as a draft", () => {
    const g = groupOutreach([lead("a", o("draft_saved", "2026-12-01T10:00:00Z"))]);
    expect(g.drafts).toHaveLength(0);
    expect(g.held.map((l) => l.id)).toEqual(["a"]);
  });
});

describe("whatsappLink", () => {
  it("builds a link with the draft typed in", () => {
    const url = whatsappLink("+972541234567", "שלום, אני מתעניין/ת בדירה?");
    expect(url).toBe(`https://wa.me/972541234567?text=${encodeURIComponent("שלום, אני מתעניין/ת בדירה?")}`);
    expect(new URL(url!).searchParams.get("text")).toBe("שלום, אני מתעניין/ת בדירה?");
  });
  it("gives no link without a usable phone", () => {
    expect(whatsappLink(null, "שלום")).toBeNull();
    expect(whatsappLink("", "שלום")).toBeNull();
  });
});

describe("wording", () => {
  it("has a reason and a stage for every status that stops a listing", () => {
    const stopped: Status[] = ["invalid_score", "below_threshold", "address_review", "invalid_model_output", "model_unavailable", "model_error"];
    for (const s of stopped) {
      expect(OUTREACH_REASON_HE[s as keyof typeof OUTREACH_REASON_HE]).toBeTruthy();
      expect(OUTREACH_STAGE_HE[s as keyof typeof OUTREACH_STAGE_HE]).toBeTruthy();
    }
  });
});
