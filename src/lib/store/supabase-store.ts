import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyProfile, type Assignment, type Course, type Profile, type StudySession } from "../types";
import { HISTORY_DAYS, type RowOf, type Store, type Table } from "./store";

function fail(action: string, error: { message: string } | null): never {
  throw new Error(`${action}: ${error?.message ?? "unknown error"}`);
}

// Columns the app writes; user_id, created_at and updated_at are set by the database.
const COLUMNS: Record<Table, string[]> = {
  courses: ["id", "code", "name", "instructor", "schedule", "color", "canvas_url", "canvas_course_id"],
  assignments: ["id", "course_id", "title", "due_date", "points", "score", "status", "source", "external_id"],
  study_sessions: ["id", "course_id", "started_at", "minutes", "mode", "note"],
};

function pick(table: Table, row: object): Record<string, unknown> {
  const src = row as Record<string, unknown>;
  return Object.fromEntries(COLUMNS[table].map((k) => [k, src[k] ?? null]));
}

export function supabaseStore(sb: SupabaseClient, userId: string): Store {
  return {
    kind: "supabase",
    async load() {
      const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
      const [p, c, a, s] = await Promise.all([
        sb.from("profiles").select("id, display_name, school, weekly_goal_hours, term_start, term_end").eq("id", userId).maybeSingle(),
        sb.from("courses").select("*").order("created_at"),
        sb.from("assignments").select("*"),
        sb.from("study_sessions").select("*").gte("started_at", since).order("started_at", { ascending: false }),
      ]);
      if (p.error) fail("Loading profile", p.error);
      if (c.error) fail("Loading classes", c.error);
      if (a.error) fail("Loading assignments", a.error);
      if (s.error) fail("Loading study time", s.error);
      const profile: Profile = p.data ? { ...p.data, weekly_goal_hours: Number(p.data.weekly_goal_hours) } : emptyProfile(userId);
      const num = (v: unknown) => (v == null ? null : Number(v));
      return {
        profile,
        courses: (c.data ?? []) as Course[],
        assignments: ((a.data ?? []) as Assignment[]).map((x) => ({ ...x, points: num(x.points), score: num(x.score) })),
        sessions: (s.data ?? []) as StudySession[],
      };
    },
    async saveProfile(profile) {
      const { error } = await sb.from("profiles").upsert({
        id: userId,
        display_name: profile.display_name,
        school: profile.school,
        weekly_goal_hours: profile.weekly_goal_hours,
        term_start: profile.term_start,
        term_end: profile.term_end,
      });
      if (error) fail("Saving profile", error);
    },
    async upsert<T extends Table>(table: T, row: RowOf<T>) {
      const { error } = await sb.from(table).upsert(pick(table, row));
      if (error) fail("Saving", error);
    },
    async upsertMany<T extends Table>(table: T, rows: RowOf<T>[]) {
      if (!rows.length) return;
      const { error } = await sb.from(table).upsert(rows.map((r) => pick(table, r)));
      if (error) fail("Saving", error);
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq("id", id);
      if (error) fail("Deleting", error);
    },
  };
}
