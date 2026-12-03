import { describe, expect, it } from "vitest";
import { dayCalendar, localStamp, mentionedWeekdays, weekdayConflict } from "@/lib/ingestion/weekday";
import { buildUserPrompt } from "@/lib/ai/prompt";

// The handover test of 3.12.2026 (a Thursday): "ביום חמישי ב-18:00" was recorded as Friday 4.12.
const SENT = "2026-12-03T13:06:00.000Z"; // 15:06 in Israel

describe("weekday of a viewing time", () => {
  it("finds the weekdays a Hebrew message names", () => {
    expect(mentionedWeekdays("כן, אפשר לבוא לראות ביום חמישי ב-18:00")).toEqual([4]);
    expect(mentionedWeekdays("אפשר ביום שני או ביום ד׳, לא בשבת")).toEqual([1, 3, 6]);
    expect(mentionedWeekdays("זה החדר השני בדירה, אפשר מחר ב-17:00")).toEqual([]);
  });

  it("flags a date that falls on another weekday than the one in the message", () => {
    const text = "מעולה, מתאים לי. נתראה ביום חמישי ב-18:00";
    expect(weekdayConflict(text, "2026-12-04T18:00:00+02:00")).toBe(true); // Friday
    expect(weekdayConflict(text, "2026-12-03T18:00:00+02:00")).toBe(false); // Thursday
    expect(weekdayConflict(text, "2026-12-10T18:00:00+02:00")).toBe(false); // next Thursday
    expect(weekdayConflict("מחר ב-18:00", "2026-12-04T18:00:00+02:00")).toBe(false); // no weekday named
  });

  it("reads the weekday in Israel time, not UTC", () => {
    // 23:30 UTC on Wednesday is already Thursday 01:30 in Israel
    expect(weekdayConflict("ביום חמישי", "2026-12-02T23:30:00.000Z")).toBe(false);
  });

  it("gives the model the local sending time and a calendar to look the day up in", () => {
    expect(localStamp(SENT)).toBe("2026-12-03 15:06 (+02:00), יום חמישי");
    const cal = dayCalendar(SENT);
    expect(cal[0]).toBe("יום חמישי = 2026-12-03 (the day the message was sent)");
    expect(cal[1]).toBe("יום שישי = 2026-12-04");
    expect(cal[7]).toBe("יום חמישי = 2026-12-10");
    const prompt = buildUserPrompt({
      candidate: null,
      message: { source: "whatsapp", author: "landlord", externalId: "x", senderLabel: "בעלת הדירה", body: "כן, אפשר לבוא לראות ביום חמישי ב-18:00", sentAtIso: SENT },
      recentHistory: [{ direction: "outbound", body: "היי", sentAtIso: "2026-12-03T13:02:00.000Z" }],
    });
    expect(prompt).toContain("sent at: 2026-12-03 15:06 (+02:00), יום חמישי");
    expect(prompt).toContain("יום חמישי = 2026-12-03 (the day the message was sent)");
    expect(prompt).toContain("[2026-12-03 15:02 (+02:00), יום חמישי] STUDENT: היי");
  });
});
