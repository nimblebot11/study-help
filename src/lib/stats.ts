import type { Assignment, Profile, StudySession } from "./types";
import { addDays, dateKey, daysUntil, parseDateKey, startOfDay, weekStart } from "./dates";

export function minutesBetween(sessions: StudySession[], from: Date, to: Date, courseId?: string): number {
  const a = from.getTime();
  const b = to.getTime();
  let total = 0;
  for (const s of sessions) {
    const t = Date.parse(s.started_at);
    if (t >= a && t < b && (!courseId || s.course_id === courseId)) total += s.minutes;
  }
  return total;
}

/** Hours studied on each day (Mon..Sun) of a week. offset 0 = this week, -1 = last week. */
export function dailyHours(sessions: StudySession[], now: Date, offset = 0, courseId?: string): number[] {
  const start = weekStart(now, offset);
  return Array.from({ length: 7 }, (_, i) => minutesBetween(sessions, addDays(start, i), addDays(start, i + 1), courseId) / 60);
}

export function weekHours(sessions: StudySession[], now: Date, offset = 0, courseId?: string): number {
  return minutesBetween(sessions, weekStart(now, offset), weekStart(now, offset + 1), courseId) / 60;
}

export function totalHours(sessions: StudySession[], courseId?: string): number {
  return sessions.reduce((t, s) => t + (!courseId || s.course_id === courseId ? s.minutes : 0), 0) / 60;
}

/** Consecutive days with any study, ending today (or yesterday, if nothing yet today). */
export function streakDays(sessions: StudySession[], now: Date): number {
  const days = new Set(sessions.map((s) => dateKey(new Date(s.started_at))));
  let d = startOfDay(now);
  if (!days.has(dateKey(d))) d = addDays(d, -1);
  let n = 0;
  while (days.has(dateKey(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

const byDue = (a: Assignment, b: Assignment) => (a.due_date ?? "9999") < (b.due_date ?? "9999") ? -1 : (a.due_date ?? "9999") > (b.due_date ?? "9999") ? 1 : a.title.localeCompare(b.title);

export function sortAssignments(list: Assignment[]): Assignment[] {
  return [...list].sort(byDue);
}

/** Not-done work due from today through `days` days ahead. */
export function upcoming(assignments: Assignment[], now: Date, days: number, courseId?: string): Assignment[] {
  return assignments
    .filter((a) => a.status !== "done" && a.due_date && (!courseId || a.course_id === courseId))
    .filter((a) => {
      const n = daysUntil(a.due_date!, now);
      return n >= 0 && n <= days;
    })
    .sort(byDue);
}

/** Past due: not done, not graded, and its due date has passed. */
export function isOverdue(a: Assignment, now: Date): boolean {
  return a.status !== "done" && a.score == null && !!a.due_date && daysUntil(a.due_date, now) < 0;
}

/** Not-done, ungraded work whose due date has passed. */
export function overdue(assignments: Assignment[], now: Date, courseId?: string): Assignment[] {
  return assignments.filter((a) => isOverdue(a, now) && (!courseId || a.course_id === courseId)).sort(byDue);
}

export function isExam(title: string): boolean {
  return /\b(exam|midterm|final|test)s?\b/i.test(title);
}

/**
 * Percent of points earned across graded work (assignments with both a score and points).
 * A scored item worth 0 points is extra credit: its score adds to earned but not to possible.
 */
export function courseGrade(assignments: Assignment[], courseId: string): { percent: number; earned: number; possible: number } | null {
  let earned = 0;
  let possible = 0;
  for (const a of assignments) {
    if (a.course_id !== courseId || a.score == null || a.points == null) continue;
    earned += a.score;
    possible += a.points;
  }
  if (!possible) return null;
  return { percent: Math.round((earned / possible) * 1000) / 10, earned, possible };
}

/**
 * Reads what a student types in a grade box: "18/20", "90%", or a bare score.
 * Returns the score and points to store, null to clear the grade, or an error message.
 */
export function parseGrade(input: string, points: number | null): { score: number; points: number } | null | { error: string } {
  const g = readGrade(input, points);
  if (g && !("error" in g) && (g.score > MAX_POINTS || g.points > MAX_POINTS)) return { error: `Scores and points can be at most ${MAX_POINTS}.` };
  return g;
}

/** Largest score or points value the database can store (numeric(8,2)). */
export const MAX_POINTS = 99999;

const NUM = String.raw`(\d+(?:\.\d+)?|\.\d+)`;

function readGrade(input: string, points: number | null): { score: number; points: number } | null | { error: string } {
  const t = input.trim();
  if (!t) return null;
  let m = t.match(new RegExp(`^${NUM}\\s*\\/\\s*${NUM}$`));
  if (m) {
    const [s, p] = [Number(m[1]), Number(m[2])];
    if (p <= 0) return { error: "Points possible must be more than 0." };
    return { score: s, points: p };
  }
  m = t.match(new RegExp(`^${NUM}\\s*%$`));
  if (m) {
    const p = points && points > 0 ? points : 100;
    return { score: Math.round(((Number(m[1]) * p) / 100) * 100) / 100, points: p };
  }
  if (new RegExp(`^${NUM}$`).test(t)) {
    // 0 points possible means extra credit, so a bare score is fine.
    if (points == null) return { error: "Add the points possible, or type it like 18/20." };
    return { score: Number(t), points };
  }
  return { error: "Type a grade like 18/20, 90% or 18." };
}

export function formatGrade(a: Pick<Assignment, "score" | "points">): string {
  if (a.score == null || a.points == null) return "";
  return `${trim(a.score)}/${trim(a.points)}`;
}

const trim = (n: number) => String(Math.round(n * 100) / 100);

export type TermStatus =
  | { kind: "unset" }
  | { kind: "before"; days: number; start: string }
  | { kind: "during"; week: number; totalWeeks: number | null }
  | { kind: "after" };

export function termStatus(p: Pick<Profile, "term_start" | "term_end">, now: Date): TermStatus {
  if (!p.term_start) return { kind: "unset" };
  const toStart = daysUntil(p.term_start, now);
  if (toStart > 0) return { kind: "before", days: toStart, start: p.term_start };
  if (p.term_end && daysUntil(p.term_end, now) < 0) return { kind: "after" };
  const week = Math.floor(-toStart / 7) + 1;
  const totalWeeks = p.term_end ? Math.ceil((daysUntil(p.term_end, parseDateKey(p.term_start)) + 1) / 7) : null;
  return { kind: "during", week, totalWeeks };
}

/** The unit word for a count (already formatted or numeric): "hour" for 1, "hours" otherwise. */
export function unitWord(n: number | string, unit: string): string {
  return Number(n) === 1 ? unit : `${unit}s`;
}

/** "1 hour", "2 hours", "1.5 hours". */
export function plural(n: number | string, unit: string): string {
  return `${n} ${unitWord(n, unit)}`;
}

export function formatHours(h: number): string {
  if (h <= 0) return "0";
  return h < 10 ? String(Math.round(h * 10) / 10) : String(Math.round(h));
}
