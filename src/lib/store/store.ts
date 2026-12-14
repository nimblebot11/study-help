import type { Assignment, Course, Profile, Snapshot, StudySession } from "../types";

export type Table = "courses" | "assignments" | "study_sessions";

export type RowOf<T extends Table> = T extends "courses" ? Course : T extends "assignments" ? Assignment : StudySession;

/** Where a student's data lives. Implemented by Supabase (accounts) and the browser (local mode). */
export interface Store {
  readonly kind: "supabase" | "local";
  load(): Promise<Snapshot>;
  saveProfile(profile: Profile): Promise<void>;
  upsert<T extends Table>(table: T, row: RowOf<T>): Promise<void>;
  upsertMany<T extends Table>(table: T, rows: RowOf<T>[]): Promise<void>;
  remove(table: Table, id: string): Promise<void>;
}

/** How far back study history is loaded. */
export const HISTORY_DAYS = 400;
