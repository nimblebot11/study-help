import { describe, expect, it } from "vitest";
import type { Assignment, StudySession } from "@/lib/types";
import { courseGrade, dailyHours, formatGrade, formatHours, isExam, overdue, parseGrade, plural, streakDays, termStatus, unitWord, upcoming, weekHours } from "@/lib/stats";

const now = new Date(2026, 11, 16, 12); // Wednesday Dec 16 2026
const at = (y: number, m: number, d: number, h = 10) => new Date(y, m, d, h).toISOString();
const sess = (course_id: string, started_at: string, minutes: number): StudySession => ({ id: Math.random().toString(), course_id, started_at, minutes, mode: "manual", note: "" });
const asg = (p: Partial<Assignment>): Assignment => ({ id: Math.random().toString(), course_id: "a", title: "x", due_date: null, points: null, score: null, status: "todo", source: "manual", external_id: null, ...p });

describe("study time", () => {
  const sessions = [
    sess("a", at(2026, 11, 14), 60), // Mon this week
    sess("b", at(2026, 11, 16), 30), // Wed
    sess("a", at(2026, 11, 13), 90), // Sun last week
    sess("a", at(2026, 11, 21), 45), // next Mon: not this week
  ];
  it("totals hours by day for the week", () => {
    expect(dailyHours(sessions, now)).toEqual([1, 0, 0.5, 0, 0, 0, 0]);
    expect(dailyHours(sessions, now, -1)[6]).toBe(1.5);
  });
  it("totals the week and filters by class", () => {
    expect(weekHours(sessions, now)).toBe(1.5);
    expect(weekHours(sessions, now, 0, "a")).toBe(1);
  });
  it("counts the streak back from today, or from yesterday when today is empty", () => {
    const s = [sess("a", at(2026, 11, 14), 5), sess("a", at(2026, 11, 15), 5), sess("a", at(2026, 11, 16), 5)];
    expect(streakDays(s, now)).toBe(3);
    expect(streakDays(s.slice(0, 2), now)).toBe(2);
    expect(streakDays([sess("a", at(2026, 11, 10), 5)], now)).toBe(0);
  });
  it("formats hours", () => {
    expect(formatHours(0)).toBe("0");
    expect(formatHours(1.26)).toBe("1.3");
    expect(formatHours(12.6)).toBe("13");
  });
});

describe("assignments", () => {
  const list = [
    asg({ title: "Later", due_date: "2026-12-30" }),
    asg({ title: "Soon", due_date: "2026-12-17" }),
    asg({ title: "Today", due_date: "2026-12-16" }),
    asg({ title: "Done", due_date: "2026-12-18", status: "done" }),
    asg({ title: "Late", due_date: "2026-12-10" }),
    asg({ title: "Undated" }),
  ];
  it("lists upcoming work in due order, skipping done, late and undated", () => {
    expect(upcoming(list, now, 14).map((a) => a.title)).toEqual(["Today", "Soon", "Later"]);
    expect(upcoming(list, now, 7).map((a) => a.title)).toEqual(["Today", "Soon"]);
  });
  it("lists overdue work", () => {
    expect(overdue(list, now).map((a) => a.title)).toEqual(["Late"]);
  });
  it("recognises exams", () => {
    expect(isExam("Midterm 2")).toBe(true);
    expect(isExam("Final Exam")).toBe(true);
    expect(isExam("Unit tests lab")).toBe(true);
    expect(isExam("Testing hypotheses HW")).toBe(false);
    expect(isExam("Problem set 4")).toBe(false);
  });
});

describe("grades", () => {
  it("reads 18/20, percentages and bare scores", () => {
    expect(parseGrade("18/20", null)).toEqual({ score: 18, points: 20 });
    expect(parseGrade(" 18 / 20 ", 50)).toEqual({ score: 18, points: 20 });
    expect(parseGrade("90%", 50)).toEqual({ score: 45, points: 50 });
    expect(parseGrade("90%", null)).toEqual({ score: 90, points: 100 });
    expect(parseGrade("45", 50)).toEqual({ score: 45, points: 50 });
    expect(parseGrade("", 50)).toBeNull();
  });
  it("explains bad grades", () => {
    expect(parseGrade("45", null)).toHaveProperty("error");
    expect(parseGrade("A-", 10)).toHaveProperty("error");
    expect(parseGrade("3/0", null)).toHaveProperty("error");
  });
  it("weights the class grade by points", () => {
    const list = [asg({ score: 18, points: 20 }), asg({ score: 70, points: 100 }), asg({ points: 50 }), asg({ course_id: "b", score: 1, points: 1 })];
    expect(courseGrade(list, "a")).toEqual({ percent: 73.3, earned: 88, possible: 120 });
    expect(courseGrade(list, "c")).toBeNull();
  });
  it("reads leading-decimal numbers and caps huge ones", () => {
    expect(parseGrade(".5/1", null)).toEqual({ score: 0.5, points: 1 });
    expect(parseGrade(".5", 2)).toEqual({ score: 0.5, points: 2 });
    expect(parseGrade("99999/99999", null)).toEqual({ score: 99999, points: 99999 });
    expect(parseGrade("100000/5", null)).toHaveProperty("error");
    expect(parseGrade("5/100000", null)).toHaveProperty("error");
    expect(parseGrade("100000", 5)).toHaveProperty("error");
  });
  it("counts 0-point items as extra credit", () => {
    expect(parseGrade("3", 0)).toEqual({ score: 3, points: 0 });
    const list = [asg({ score: 18, points: 20 }), asg({ score: 2, points: 0 })];
    expect(courseGrade(list, "a")).toEqual({ percent: 100, earned: 20, possible: 20 });
    expect(courseGrade([asg({ score: 2, points: 0 })], "a")).toBeNull();
    expect(formatGrade({ score: 2, points: 0 })).toBe("2/0");
  });
  it("formats a stored grade", () => {
    expect(formatGrade({ score: 18, points: 20 })).toBe("18/20");
    expect(formatGrade({ score: null, points: 20 })).toBe("");
  });
});

describe("semester", () => {
  const p = { term_start: "2027-01-25", term_end: "2027-05-14" };
  it("counts down before it starts", () => {
    expect(termStatus(p, now)).toEqual({ kind: "before", days: 40, start: "2027-01-25" });
  });
  it("gives the week number during the term", () => {
    expect(termStatus(p, new Date(2027, 0, 25, 8))).toEqual({ kind: "during", week: 1, totalWeeks: 16 });
    expect(termStatus(p, new Date(2027, 1, 1))).toMatchObject({ week: 2 });
    expect(termStatus(p, new Date(2027, 4, 14))).toMatchObject({ week: 16 });
  });
  it("knows when it is over or unset", () => {
    expect(termStatus(p, new Date(2027, 4, 15))).toEqual({ kind: "after" });
    expect(termStatus({ term_start: null, term_end: null }, now)).toEqual({ kind: "unset" });
  });
});

describe("graded work", () => {
  it("is never overdue", () => {
    const late = asg({ due_date: "2026-12-01" });
    const graded = asg({ due_date: "2026-12-01", score: 8, points: 10 });
    expect(overdue([late, graded], now)).toEqual([late]);
  });
});

describe("plural", () => {
  it("uses the singular for exactly one", () => {
    expect(plural("1", "hour")).toBe("1 hour");
    expect(plural(1.5, "hour")).toBe("1.5 hours");
    expect(plural("0", "hour")).toBe("0 hours");
    expect(unitWord(1, "hour")).toBe("hour");
  });
});
