import { describe, expect, it } from "vitest";
import { BREAK_MS, FOCUS_MS, display, holdsOtherClass, initialTimer, parseLogEntry, parseTimer, pause, prefer, sameTimer, start, stop, tick, type TimerState } from "@/lib/timer";

const MIN = 60_000;
const T0 = 1_800_000_000_000;

describe("stopwatch", () => {
  it("counts across pauses and logs the total", () => {
    let s = start(initialTimer, T0, "c1");
    s = pause(s, T0 + 10 * MIN);
    expect(display(s, T0 + 99 * MIN)).toBe(10 * MIN);
    s = start(s, T0 + 20 * MIN, "c1");
    const { state, log } = stop(s, T0 + 35 * MIN);
    expect(log).toEqual({ courseId: "c1", startedAt: T0, minutes: 25, mode: "stopwatch" });
    expect(state.running).toBe(false);
    expect(state.courseId).toBe("c1");
  });
  it("does not log under a minute", () => {
    const s = start(initialTimer, T0, "c1");
    expect(stop(s, T0 + 20_000).log).toBeNull();
  });
  it("ignores start while running", () => {
    const s = start(initialTimer, T0, "c1");
    expect(start(s, T0 + 5 * MIN, "c2")).toBe(s);
  });
});

describe("pomodoro", () => {
  const pomo: TimerState = { ...initialTimer, mode: "pomodoro" };
  it("counts down the focus block", () => {
    const s = start(pomo, T0, "c1");
    expect(display(s, T0 + 5 * MIN)).toBe(20 * MIN);
  });
  it("logs a finished focus block and starts the break", () => {
    const s = start(pomo, T0, "c1");
    const r = tick(s, T0 + FOCUS_MS + 1000);
    expect(r.event).toBe("focus-done");
    expect(r.logs).toEqual([{ courseId: "c1", startedAt: T0, minutes: 25, mode: "pomodoro" }]);
    expect(r.state.phase).toBe("break");
    expect(display(r.state, T0 + FOCUS_MS + 1000)).toBe(BREAK_MS - 1000);
  });
  it("stops after the break and waits", () => {
    let s = tick(start(pomo, T0, "c1"), T0 + FOCUS_MS).state;
    const r = tick(s, T0 + FOCUS_MS + BREAK_MS + 5);
    expect(r.event).toBe("break-done");
    expect(r.state.running).toBe(false);
    expect(r.state.phase).toBe("focus");
    s = start(r.state, T0 + 40 * MIN, "c1");
    expect(s.blockStart).toBe(T0 + 40 * MIN);
  });
  it("logs only one block when left running overnight", () => {
    const r = tick(start(pomo, T0, "c1"), T0 + 10 * 60 * MIN);
    expect(r.logs).toHaveLength(1);
    expect(r.state.running).toBe(false);
  });
  it("respects pauses inside a focus block", () => {
    let s = start(pomo, T0, "c1");
    s = pause(s, T0 + 10 * MIN);
    s = start(s, T0 + 60 * MIN, "c1");
    expect(tick(s, T0 + 74 * MIN).event).toBeNull();
    expect(tick(s, T0 + 75 * MIN).event).toBe("focus-done");
  });
  it("never logs break time on stop", () => {
    const onBreak = tick(start(pomo, T0, "c1"), T0 + FOCUS_MS).state;
    expect(stop(onBreak, T0 + FOCUS_MS + 3 * MIN).log).toBeNull();
  });
});

describe("sharing the timer between tabs", () => {
  it("round-trips a saved timer and rejects junk", () => {
    const s = start(initialTimer, T0, "c1");
    expect(parseTimer(JSON.stringify(s))).toEqual(s);
    expect(parseTimer(null)).toEqual(initialTimer);
    expect(parseTimer("{bad")).toEqual(initialTimer);
    expect(parseTimer(JSON.stringify({ mode: "stopwatch", banked: "x" }))).toEqual(initialTimer);
  });
  it("tells when another tab has moved the timer on", () => {
    const s = start(initialTimer, T0, "c1");
    expect(sameTimer(parseTimer(JSON.stringify(s)), s)).toBe(true);
    const handled = tick(start({ ...initialTimer, mode: "pomodoro" }, T0, "c1"), T0 + FOCUS_MS).state;
    expect(sameTimer(handled, start({ ...initialTimer, mode: "pomodoro" }, T0, "c1"))).toBe(false);
    expect(sameTimer(stop(s, T0 + 5 * MIN).state, s)).toBe(false);
  });
  it("reads a saved long session waiting for confirmation", () => {
    const e = { courseId: "c1", startedAt: T0, minutes: 300, mode: "stopwatch" as const };
    expect(parseLogEntry(JSON.stringify(e))).toEqual(e);
    expect(parseLogEntry(null)).toBeNull();
    expect(parseLogEntry(JSON.stringify({ courseId: "c1", minutes: "x" }))).toBeNull();
  });
});

describe("choosing a class", () => {
  it("prefer only moves an idle timer", () => {
    expect(prefer(initialTimer, "c2").courseId).toBe("c2");
    const paused = pause(start(initialTimer, T0, "c1"), T0 + 5 * MIN);
    expect(prefer(paused, "c2")).toBe(paused);
  });
  it("knows when paused time belongs to another class", () => {
    const paused = pause(start(initialTimer, T0, "c1"), T0 + 5 * MIN);
    expect(holdsOtherClass(paused, "c2")).toBe(true);
    expect(holdsOtherClass(paused, "c1")).toBe(false);
    expect(holdsOtherClass(start(initialTimer, T0, "c1"), "c2")).toBe(false);
    expect(holdsOtherClass({ ...initialTimer, courseId: "c1" }, "c2")).toBe(false);
  });
});
