import { emptyProfile, type Snapshot } from "../types";
import type { RowOf, Store, Table } from "./store";

// Local mode keeps everything in this browser. Used when no Supabase project is configured
// (development, tests). Mirrors the database's cascade deletes.

const KEY = "studyhelp:local:v1";
export const LOCAL_USER_ID = "00000000-0000-4000-8000-000000000000";

type Shape = Omit<Snapshot, "sessions"> & { study_sessions: Snapshot["sessions"] };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Keeps only entries that look like rows (objects with a string id); anything else becomes []. */
function rows(v: unknown): unknown[] {
  return Array.isArray(v) ? v.filter((r) => isObject(r) && typeof r.id === "string") : [];
}

function read(): Shape {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v: unknown = JSON.parse(raw);
      const o = isObject(v) ? v : {};
      return {
        profile: { ...emptyProfile(LOCAL_USER_ID), ...(isObject(o.profile) ? o.profile : {}) },
        courses: rows(o.courses),
        assignments: rows(o.assignments),
        study_sessions: rows(o.study_sessions),
      } as Shape;
    }
  } catch {
    /* unreadable: start empty */
  }
  return { profile: emptyProfile(LOCAL_USER_ID), courses: [], assignments: [], study_sessions: [] };
}

function write(s: Shape) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function localStore(): Store {
  return {
    kind: "local",
    async load() {
      const s = read();
      return { profile: s.profile, courses: s.courses, assignments: s.assignments, sessions: s.study_sessions };
    },
    async saveProfile(profile) {
      const s = read();
      write({ ...s, profile });
    },
    async upsert<T extends Table>(table: T, row: RowOf<T>) {
      const s = read();
      const list = s[table] as RowOf<T>[];
      const i = list.findIndex((r) => r.id === row.id);
      if (i < 0) list.push(row);
      else list[i] = row;
      write(s);
    },
    async upsertMany<T extends Table>(table: T, rows: RowOf<T>[]) {
      for (const r of rows) await this.upsert(table, r);
    },
    async remove(table, id) {
      const s = read();
      if (table === "courses") {
        s.courses = s.courses.filter((r) => r.id !== id);
        s.assignments = s.assignments.filter((r) => r.course_id !== id);
        s.study_sessions = s.study_sessions.filter((r) => r.course_id !== id);
      } else if (table === "assignments") s.assignments = s.assignments.filter((r) => r.id !== id);
      else s.study_sessions = s.study_sessions.filter((r) => r.id !== id);
      write(s);
    },
  };
}
