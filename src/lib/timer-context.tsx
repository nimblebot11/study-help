"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useData } from "./data";
import { useToast } from "./toast";
import * as T from "./timer";
import { newId } from "./ids";

/** Sessions longer than this are confirmed before logging (a timer left running by mistake). */
export const LONG_SESSION_MIN = 180;

type PendingLog = T.LogEntry;

type Ctx = {
  state: T.TimerState;
  now: number;
  start(courseId?: string): void;
  pause(): void;
  stop(): void;
  setCourse(id: string): void;
  setMode(mode: T.TimerMode): void;
  /** Points an idle timer at this class; does nothing while the timer is in use. */
  prefer(courseId: string): void;
  pending: PendingLog | null;
  confirmPending(minutes: number | null): void;
};

const TimerContext = createContext<Ctx | null>(null);

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function put(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* private mode: timer just won't survive a reload */
  }
}

/**
 * The timer is saved in localStorage and shared by every tab: each change is written at once,
 * other tabs adopt it from the `storage` event, and before logging a tab checks that the saved
 * timer is still the one it is about to log (so two tabs never log the same session).
 */
export function TimerProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const key = `studyhelp:timer:${userId}`;
  const pendingKey = `${key}:pending`;
  const { data, logSession } = useData();
  const toast = useToast();
  const [state, setState] = useState<T.TimerState>(T.initialTimer);
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPendingState] = useState<PendingLog | null>(null);
  const stateRef = useRef(state);
  const coursesRef = useRef(data.courses);
  const knownCourses = useRef<Set<string> | null>(null);

  const adopt = useCallback((s: T.TimerState) => {
    stateRef.current = s;
    setState(s);
  }, []);

  const commit = useCallback(
    (s: T.TimerState) => {
      adopt(s);
      put(key, JSON.stringify(s));
    },
    [adopt, key],
  );

  /** True if the saved timer is still `s` (or nothing is saved), i.e. no other tab has moved on. */
  const owns = useCallback(
    (s: T.TimerState) => {
      const raw = get(key);
      return raw === null || T.sameTimer(T.parseTimer(raw), s);
    },
    [key],
  );

  const setPending = useCallback(
    (p: PendingLog | null) => {
      setPendingState(p);
      put(pendingKey, p && JSON.stringify(p));
    },
    [pendingKey],
  );

  const discardIfDeleted = useCallback(
    (s: T.TimerState) => {
      if (T.isIdle(s) || !s.courseId || coursesRef.current.some((c) => c.id === s.courseId)) return false;
      commit({ ...T.initialTimer, mode: s.mode });
      toast("The timer was stopped because its class was deleted.");
      return true;
    },
    [commit, toast],
  );

  useEffect(() => {
    // The saved timer lives in this browser, so it can only be read after mount.
    const s = T.parseTimer(get(key));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    adopt(s);
    // A class missing on load was deleted (in another tab or on another device).
    discardIfDeleted(s);
    setPendingState(T.parseLogEntry(get(pendingKey)));
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) adopt(T.parseTimer(e.newValue));
      else if (e.key === pendingKey) setPendingState(T.parseLogEntry(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, pendingKey, adopt, discardIfDeleted]);

  // If the class the timer is timing is deleted, discard the timer rather than give its time to another class.
  useEffect(() => {
    coursesRef.current = data.courses;
    const ids = new Set(data.courses.map((c) => c.id));
    const prev = knownCourses.current;
    knownCourses.current = ids;
    const s = stateRef.current;
    // Only a class this tab knew about counts as deleted: another tab may time a class this tab hasn't loaded.
    if (prev && s.courseId && prev.has(s.courseId) && !ids.has(s.courseId)) discardIfDeleted(s);
  }, [data.courses, discardIfDeleted]);

  const save = useCallback(
    (entry: T.LogEntry) => {
      if (!data.courses.some((c) => c.id === entry.courseId)) return;
      logSession({ id: newId(), course_id: entry.courseId, started_at: new Date(entry.startedAt).toISOString(), minutes: Math.min(1440, entry.minutes), mode: entry.mode, note: "" });
    },
    [data.courses, logSession],
  );

  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      // Side effects (logging, toasts) happen here, never inside a state updater.
      const cur = stateRef.current;
      const r = T.tick(cur, t);
      if (!r.event) return;
      if (!owns(cur)) {
        // Another tab already handled this block.
        adopt(T.parseTimer(get(key)));
        return;
      }
      commit(r.state);
      r.logs.forEach(save);
      if (r.event === "focus-done") toast("Focus block logged. Take a 5 minute break.");
      else toast("Break's over. Start the next focus block when you're ready.");
    }, 1000);
    return () => clearInterval(id);
  }, [save, toast, owns, adopt, commit, key]);

  const prefer = useCallback(
    (courseId: string) => {
      const s = stateRef.current;
      const next = T.prefer(s, courseId);
      if (next !== s) commit(next);
    },
    [commit],
  );

  /** Stops the timer and logs its time (asking first for a long session). Returns the reset state, or null if another tab got there first. */
  const finish = (): T.TimerState | null => {
    const cur = stateRef.current;
    if (!owns(cur)) {
      adopt(T.parseTimer(get(key)));
      toast("The timer was already changed in another tab.");
      return null;
    }
    const { state: next, log } = T.stop(cur, Date.now());
    commit(next);
    if (!log) {
      if (cur.phase === "break") toast("Break ended. The focus block was already logged.");
      else toast("Timer reset. Under a minute, so nothing was logged.");
    } else if (log.minutes > LONG_SESSION_MIN) {
      setPending(log);
    } else {
      save(log);
      toast(`Logged ${log.minutes} min.`);
    }
    return next;
  };

  // An idle timer whose class is gone falls back to the first class; a timer in use keeps its own.
  const validCourse = state.courseId && data.courses.some((c) => c.id === state.courseId) ? state.courseId : T.isIdle(state) ? (data.courses[0]?.id ?? null) : state.courseId;

  const value: Ctx = {
    state: { ...state, courseId: validCourse },
    now,
    start(courseId) {
      const cid = courseId ?? validCourse;
      if (!cid) {
        toast("Add a class first, then start the timer.");
        return;
      }
      let s = stateRef.current;
      if (s.running) return;
      // Paused time for another class is logged to that class before switching.
      if (T.holdsOtherClass(s, cid)) {
        const next = finish();
        if (!next) return;
        s = next;
      }
      const t = Date.now();
      setNow(t);
      commit(T.start({ ...s, courseId: cid }, t, cid));
    },
    pause() {
      commit(T.pause(stateRef.current, Date.now()));
    },
    stop() {
      finish();
    },
    setCourse(id) {
      let s = stateRef.current;
      if (s.running) return;
      if (T.holdsOtherClass(s, id)) {
        const next = finish();
        if (!next) return;
        s = next;
      }
      commit({ ...s, courseId: id });
    },
    setMode(mode) {
      const s = stateRef.current;
      if (T.isIdle(s)) commit({ ...s, mode, phase: "focus" });
    },
    prefer,
    pending,
    confirmPending(minutes) {
      if (pending && minutes && minutes >= 1) {
        save({ ...pending, minutes: Math.min(1440, Math.round(minutes)) });
        toast(`Logged ${Math.min(1440, Math.round(minutes))} min.`);
      }
      setPending(null);
    },
  };

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimer(): Ctx {
  const v = useContext(TimerContext);
  if (!v) throw new Error("useTimer must be used inside TimerProvider");
  return v;
}
