"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Store } from "./store/store";
import type { Assignment, Course, Profile, Snapshot, StudySession } from "./types";
import { useToast } from "./toast";

type Status = { kind: "loading" } | { kind: "ready" } | { kind: "error"; message: string };

type Actions = {
  saveProfile(p: Profile): Promise<boolean>;
  saveCourse(c: Course): Promise<boolean>;
  deleteCourse(id: string): Promise<boolean>;
  saveAssignment(a: Assignment): Promise<boolean>;
  saveAssignments(list: Assignment[]): Promise<boolean>;
  deleteAssignment(id: string): Promise<boolean>;
  logSession(s: StudySession): Promise<boolean>;
  deleteSession(id: string): Promise<boolean>;
  reload(): Promise<void>;
};

type Ctx = { status: Status; data: Snapshot; storeKind: Store["kind"] } & Actions;

const DataContext = createContext<Ctx | null>(null);

const replace = <T extends { id: string }>(list: T[], row: T) => {
  const i = list.findIndex((x) => x.id === row.id);
  if (i < 0) return [...list, row];
  const copy = list.slice();
  copy[i] = row;
  return copy;
};

/**
 * Holds the signed-in student's data. Changes show at once (optimistic) and are then saved;
 * if a save fails, the student is told and the data is reloaded from the store so the screen
 * never shows something that wasn't saved.
 */
export function DataProvider({ store, initial, children }: { store: Store; initial: Snapshot; children: ReactNode }) {
  const [data, setData] = useState<Snapshot>(initial);
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const toast = useToast();
  const storeRef = useRef(store);

  const reload = useCallback(async () => {
    try {
      const snap = await storeRef.current.load();
      setData(snap);
      setStatus({ kind: "ready" });
    } catch (e) {
      setStatus({ kind: "error", message: e instanceof Error ? e.message : "Could not load your data." });
    }
  }, []);

  useEffect(() => {
    storeRef.current = store;
    reload();
  }, [store, reload]);

  // Local mode: another tab of the app changed the saved data, so load it again.
  useEffect(() => {
    if (store.kind !== "local") return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === "studyhelp:local:v1") reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [store.kind, reload]);

  const run = useCallback(
    async (apply: (d: Snapshot) => Snapshot, save: () => Promise<void>, what: string) => {
      setData(apply);
      try {
        await save();
        return true;
      } catch (e) {
        console.error(e);
        toast(`Couldn't save ${what}. Check your connection and try again.`, "error");
        await reload();
        return false;
      }
    },
    [toast, reload],
  );

  const actions: Actions = useMemo(
    () => ({
      saveProfile: (p) => run((d) => ({ ...d, profile: p }), () => storeRef.current.saveProfile(p), "your profile"),
      saveCourse: (c) => run((d) => ({ ...d, courses: replace(d.courses, c) }), () => storeRef.current.upsert("courses", c), "the class"),
      deleteCourse: (id) =>
        run(
          (d) => ({
            ...d,
            courses: d.courses.filter((c) => c.id !== id),
            assignments: d.assignments.filter((a) => a.course_id !== id),
            sessions: d.sessions.filter((s) => s.course_id !== id),
          }),
          () => storeRef.current.remove("courses", id),
          "the change",
        ),
      saveAssignment: (a) => run((d) => ({ ...d, assignments: replace(d.assignments, a) }), () => storeRef.current.upsert("assignments", a), "the assignment"),
      saveAssignments: (list) =>
        run((d) => ({ ...d, assignments: list.reduce(replace, d.assignments) }), () => storeRef.current.upsertMany("assignments", list), "the assignments"),
      deleteAssignment: (id) => run((d) => ({ ...d, assignments: d.assignments.filter((a) => a.id !== id) }), () => storeRef.current.remove("assignments", id), "the change"),
      logSession: (s) => run((d) => ({ ...d, sessions: [s, ...d.sessions] }), () => storeRef.current.upsert("study_sessions", s), "your study time"),
      deleteSession: (id) => run((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }), () => storeRef.current.remove("study_sessions", id), "the change"),
      reload,
    }),
    [run, reload],
  );

  const value = useMemo(() => ({ status, data, storeKind: store.kind, ...actions }), [status, data, store.kind, actions]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): Ctx {
  const v = useContext(DataContext);
  if (!v) throw new Error("useData must be used inside DataProvider");
  return v;
}

export function useCourse(id: string | undefined): Course | undefined {
  const { data } = useData();
  return data.courses.find((c) => c.id === id);
}
