// Study timer as a pure state machine so it can be tested and saved between page loads.
// The component calls these with Date.now() and saves the returned state.

export const FOCUS_MS = 25 * 60_000;
export const BREAK_MS = 5 * 60_000;

export type TimerMode = "stopwatch" | "pomodoro";

export type TimerState = {
  courseId: string | null;
  mode: TimerMode;
  running: boolean;
  /** When the current run segment began (ms), valid while running. */
  segmentStart: number;
  /** Time banked from earlier segments of this block (ms). */
  banked: number;
  phase: "focus" | "break";
  /** When this study block first started (ms), for the logged session. */
  blockStart: number;
};

export type LogEntry = { courseId: string; startedAt: number; minutes: number; mode: TimerMode };

export const initialTimer: TimerState = { courseId: null, mode: "stopwatch", running: false, segmentStart: 0, banked: 0, phase: "focus", blockStart: 0 };

export function elapsed(s: TimerState, now: number): number {
  return s.banked + (s.running ? Math.max(0, now - s.segmentStart) : 0);
}

/** What the clock face shows: time so far (stopwatch) or time left (pomodoro). */
export function display(s: TimerState, now: number): number {
  if (s.mode === "stopwatch") return elapsed(s, now);
  return Math.max(0, (s.phase === "focus" ? FOCUS_MS : BREAK_MS) - elapsed(s, now));
}

export function isIdle(s: TimerState): boolean {
  return !s.running && s.banked === 0;
}

export function start(s: TimerState, now: number, courseId: string): TimerState {
  if (s.running) return s;
  const fresh = isIdle(s) && s.phase === "focus";
  return { ...s, courseId, running: true, segmentStart: now, blockStart: fresh ? now : s.blockStart || now };
}

export function pause(s: TimerState, now: number): TimerState {
  if (!s.running) return s;
  return { ...s, running: false, banked: elapsed(s, now) };
}

/** Stops and resets. Logs the focus time if it reached a minute (breaks are never logged). */
export function stop(s: TimerState, now: number): { state: TimerState; log: LogEntry | null } {
  const ms = s.phase === "focus" ? elapsed(s, now) : 0;
  const minutes = Math.round(ms / 60_000);
  const log = s.courseId && minutes >= 1 ? { courseId: s.courseId, startedAt: s.blockStart || now - ms, minutes, mode: s.mode } : null;
  return { state: { ...initialTimer, courseId: s.courseId, mode: s.mode }, log };
}

/**
 * Advances a running pomodoro: when a focus block ends it is logged and a break starts;
 * when the break ends the timer stops and waits for the student to start the next block.
 * So a timer left running overnight logs at most one focus block.
 */
export function tick(s: TimerState, now: number): { state: TimerState; logs: LogEntry[]; event: "focus-done" | "break-done" | null } {
  if (s.mode !== "pomodoro" || !s.running) return { state: s, logs: [], event: null };
  if (s.phase === "focus") {
    if (elapsed(s, now) < FOCUS_MS) return { state: s, logs: [], event: null };
    const focusEnd = s.segmentStart + (FOCUS_MS - s.banked);
    const logs = s.courseId ? [{ courseId: s.courseId, startedAt: s.blockStart, minutes: FOCUS_MS / 60_000, mode: "pomodoro" as const }] : [];
    const onBreak: TimerState = { ...s, phase: "break", banked: 0, segmentStart: focusEnd };
    if (elapsed(onBreak, now) < BREAK_MS) return { state: onBreak, logs, event: "focus-done" };
    return { state: { ...initialTimer, courseId: s.courseId, mode: s.mode }, logs, event: "break-done" };
  }
  if (elapsed(s, now) < BREAK_MS) return { state: s, logs: [], event: null };
  return { state: { ...initialTimer, courseId: s.courseId, mode: s.mode }, logs: [], event: "break-done" };
}
