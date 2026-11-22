import { describe, expect, it } from "vitest";
import { CANDIDATE_STATUSES, isForwardTransition, isValidStatus, STATUS_LABELS_HE } from "@/lib/crm/status";
import { normalizePhone, normalizeEmail } from "@/lib/crm/phone";

describe("status enum", () => {
  it("has a Hebrew label for every status", () => {
    for (const s of CANDIDATE_STATUSES) expect(STATUS_LABELS_HE[s]).toBeTruthy();
  });
  it("validates strings", () => {
    expect(isValidStatus("SAVED")).toBe(true);
    expect(isValidStatus("nope")).toBe(false);
  });
  it("distinguishes proposed from confirmed viewing", () => {
    expect(isForwardTransition("CONTACTED", "VIEWING_PROPOSED")).toBe(true);
    expect(isForwardTransition("VIEWING_CONFIRMED", "VIEWING_PROPOSED")).toBe(false);
    expect(isForwardTransition("SAVED", "UNAVAILABLE")).toBe(true);
    expect(isForwardTransition("SIGNED", "SAVED")).toBe(false);
  });
});

describe("identity normalization", () => {
  it("normalizes Israeli phones to E.164", () => {
    expect(normalizePhone("050-555-0001")).toBe("+972505550001");
    expect(normalizePhone("+972 50 555 0001")).toBe("+972505550001");
    expect(normalizePhone("abc")).toBeNull();
  });
  it("normalizes emails", () => {
    expect(normalizeEmail(" Dana.Levi@Example.com ")).toBe("dana.levi@example.com");
    expect(normalizeEmail("nope")).toBeNull();
  });
});
