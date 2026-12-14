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
  pending: PendingLog | null;
  confirmPending(minutes: number | null): void;
};

const TimerContext = createContext<Ctx | null>(null);

function load(key: string): T.TimerState {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    if (v && typeof v === "object" && (v.mode === "stopwatch" || v.mode === "pomodoro")) return { ...T.initialTimer, ...v };
  } catch {
    /* ignore */
  }
  return T.initialTimer;
}

export function TimerProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const key = `studyhelp:timer:${userId}`;
  const { data, logSession } = useData();
  const toast = useToast();
  const [state, setState] = useState<T.TimerState>(T.initialTimer);
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState<PendingLog | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    // The saved timer lives in this browser, so it can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(load(key));
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      /* private mode: timer just won't survive a reload */
    }
  }, [key, state]);

  const save = useCallback(
    (entry: T.LogEntry) => {
      if (!data.courses.some((c) => c.id === entry.courseId)) return;
      logSession({ id: newId(), course_id: entry.courseId, started_at: new Date(entry.startedAt).toISOString(), minutes: Math.min(1440, entry.minutes), mode: entry.mode, note: "" });
    },
    [data.courses, logSession],
  );

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      // Side effects (logging, toasts) happen here, never inside a state updater.
      const r = T.tick(stateRef.current, t);
      if (!r.event) return;
      stateRef.current = r.state;
      setState(r.state);
      r.logs.forEach(save);
      if (r.event === "focus-done") toast("Focus block logged. Take a 5 minute break.");
      else toast("Break's over. Start the next focus block when you're ready.");
    }, 1000);
    return () => clearInterval(id);
  }, [save, toast]);

  // If the class the timer points at is deleted, point it at another one.
  const validCourse = state.courseId && data.courses.some((c) => c.id === state.courseId) ? state.courseId : (data.courses[0]?.id ?? null);

  const value: Ctx = {
    state: { ...state, courseId: validCourse },
    now,
    start(courseId) {
      const cid = courseId ?? validCourse;
      if (!cid) {
        toast("Add a class first, then start the timer.");
        return;
      }
      setNow(Date.now());
      setState((s) => T.start({ ...s, courseId: cid }, Date.now(), cid));
    },
    pause() {
      setState((s) => T.pause(s, Date.now()));
    },
    stop() {
      const { state: next, log } = T.stop({ ...state, courseId: validCourse }, Date.now());
      setState(next);
      if (!log) {
        toast("Timer reset. Under a minute, so nothing was logged.");
        return;
      }
      if (log.minutes > LONG_SESSION_MIN) {
        setPending(log);
        return;
      }
      save(log);
      toast(`Logged ${log.minutes} min.`);
    },
    setCourse(id) {
      setState((s) => (s.running ? s : { ...s, courseId: id }));
    },
    setMode(mode) {
      setState((s) => (T.isIdle(s) ? { ...s, mode, phase: "focus" } : s));
    },
    pending,
    confirmPending(minutes) {
      if (pending && minutes && minutes >= 1) {
        save({ ...pending, minutes: Math.min(1440, Math.round(minutes)) });
        toast(`Logged ${Math.round(minutes)} min.`);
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
