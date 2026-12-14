import { describe, expect, it } from "vitest";
import { addDays, dateKey, daysUntil, formatClock, isDateKey, monthGrid, parseDateKey, relativeDay, weekStart } from "@/lib/dates";

describe("dates", () => {
  it("round-trips local date keys without UTC shifts", () => {
    expect(dateKey(parseDateKey("2027-01-25"))).toBe("2027-01-25");
    expect(parseDateKey("2027-01-25").getHours()).toBe(0);
  });
  it("validates date keys", () => {
    expect(isDateKey("2027-02-28")).toBe(true);
    expect(isDateKey("2027-02-30")).toBe(false);
    expect(isDateKey("Feb 3")).toBe(false);
    expect(isDateKey(null)).toBe(false);
  });
  it("finds Monday as the start of the week", () => {
    expect(dateKey(weekStart(new Date(2026, 11, 14, 15)))).toBe("2026-12-14"); // Monday
    expect(dateKey(weekStart(new Date(2026, 11, 20, 23)))).toBe("2026-12-14"); // Sunday
    expect(dateKey(weekStart(new Date(2026, 11, 14), -1))).toBe("2026-12-07");
  });
  it("counts calendar days, including across daylight saving changes", () => {
    const now = new Date(2027, 2, 13, 23, 30); // night before US DST starts
    expect(daysUntil("2027-03-14", now)).toBe(1);
    expect(daysUntil("2027-03-20", now)).toBe(7);
    expect(daysUntil("2027-03-12", now)).toBe(-1);
  });
  it("describes days relative to today", () => {
    const now = new Date(2026, 11, 14, 9);
    expect(relativeDay("2026-12-14", now)).toBe("today");
    expect(relativeDay("2026-12-15", now)).toBe("tomorrow");
    expect(relativeDay("2026-12-20", now)).toBe("in 6 days");
    expect(relativeDay("2026-12-11", now)).toBe("3 days ago");
  });
  it("builds a 6-week month grid starting Monday", () => {
    const g = monthGrid(new Date(2027, 1, 1)); // Feb 2027 starts on a Monday
    expect(g).toHaveLength(42);
    expect(dateKey(g[0])).toBe("2027-02-01");
    const dec = monthGrid(new Date(2026, 11, 1)); // Dec 1 2026 is a Tuesday
    expect(dateKey(dec[0])).toBe("2026-11-30");
  });
  it("adds days keeping the wall-clock time", () => {
    expect(addDays(new Date(2027, 0, 31, 10), 1).getMonth()).toBe(1);
  });
  it("formats the clock", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(65_000)).toBe("01:05");
    expect(formatClock(3_725_000)).toBe("1:02:05");
    expect(formatClock(-5)).toBe("00:00");
  });
});
