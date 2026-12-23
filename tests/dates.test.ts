import { describe, expect, it } from "vitest";
import { readableDates, relativeHe } from "@/lib/utils";

describe("relativeHe", () => {
  // 23.12.2026, 02:00 in Israel
  const now = new Date("2026-12-23T00:00:00Z");
  const ago = (hours: number) => relativeHe(new Date(now.getTime() - hours * 3_600_000), now);

  it("uses natural Hebrew for one and two", () => {
    expect(relativeHe(new Date(now.getTime() - 60_000), now)).toBe("לפני דקה");
    expect(ago(1)).toBe("לפני שעה");
    expect(ago(2)).toBe("לפני שעתיים");
    expect(ago(5)).toBe("לפני 5 שע׳");
  });

  it("counts calendar days in Israel from a day on", () => {
    expect(ago(25)).toBe("אתמול"); // 22.12, 01:00
    expect(ago(27)).toBe("לפני יומיים"); // 21.12, 23:00: more than a day, but not yesterday
    expect(ago(24 * 4)).toBe("לפני 4 ימים");
    expect(ago(24 * 10)).toBe("13.12.2026");
  });

  it("never calls the same calendar day a day ago", () => {
    expect(relativeHe(new Date("2026-12-22T22:05:00Z"), new Date("2026-12-23T21:55:00Z"))).toBe("לפני 24 שע׳");
  });
});

describe("readableDates", () => {
  it("turns a machine timestamp inside a sentence into Israel time", () => {
    expect(readableDates("עדכון מועד סיור ל-2026-12-03T18:00:00+02:00")).toBe("עדכון מועד סיור ל-3.12.2026 בשעה 18:00");
    expect(readableDates("2026-12-03T16:00:00.000Z")).toBe("3.12.2026 בשעה 18:00");
    expect(readableDates("2026-07-03T18:00+03:00 או 2026-07-04T09:30+03:00")).toBe("3.7.2026 בשעה 18:00 או 4.7.2026 בשעה 09:30");
  });

  it("keeps a time without an offset as written, and leaves other text alone", () => {
    expect(readableDates("2026-12-03T18:00:00")).toBe("3.12.2026 בשעה 18:00");
    expect(readableDates("שכר הדירה (3400) שונה מהרשום (3200), 3.12.2026")).toBe("שכר הדירה (3400) שונה מהרשום (3200), 3.12.2026");
  });
});
