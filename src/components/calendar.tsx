"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MONTHS, addDays, dateKey, monthGrid, parseDateKey, shortDate } from "@/lib/dates";
import type { Assignment, Course } from "@/lib/types";
import { Icon } from "./icon";

function dueByDay(assignments: Assignment[]) {
  const m = new Map<string, Assignment[]>();
  for (const a of assignments) if (a.due_date) m.set(a.due_date, [...(m.get(a.due_date) ?? []), a]);
  return m;
}

/** Black or white, whichever reads better on a class color (WCAG relative luminance). */
export function textOn(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#fff";
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  // Contrast with white is 1.05/(L+.05); with near-black #1b1b1b it is (L+.05)/(0.0116+.05).
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0616 ? "#fff" : "#1b1b1b";
}

/**
 * Month grid state with keyboard support: one day is in the tab order, the arrow keys
 * move between days (crossing into the next or previous month), Home/End jump within the week.
 */
function useMonthGrid(now: Date) {
  const todayKey = dateKey(now);
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [focusKey, setFocusKey] = useState(todayKey);
  const [selected, setSelected] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const days = monthGrid(month);
  const keys = days.map(dateKey);
  const active = keys.includes(focusKey) && parseDateKey(focusKey).getMonth() === month.getMonth() ? focusKey : keys.includes(todayKey) && now.getMonth() === month.getMonth() ? todayKey : dateKey(month);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-k="${active}"]`)?.focus();
  }, [active]);

  const goTo = (d: Date) => {
    moved.current = true;
    setFocusKey(dateKey(d));
    if (d.getMonth() !== month.getMonth() || d.getFullYear() !== month.getFullYear()) setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
  };
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const today = () => {
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setFocusKey(todayKey);
    setSelected(todayKey);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>, k: string) => {
    const d = parseDateKey(k);
    const dow = (d.getDay() + 6) % 7;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -dow, End: 6 - dow };
    if (e.key in step) {
      e.preventDefault();
      goTo(addDays(d, step[e.key]));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      goTo(new Date(d.getFullYear(), d.getMonth() + (e.key === "PageUp" ? -1 : 1), Math.min(d.getDate(), 28)));
    }
  };
  return { month, days, keys, active, grid, shift, today, onKeyDown, selected, setSelected, todayKey };
}

function MonthNav({ month, shift, today }: { month: Date; shift: (n: number) => void; today?: () => void }) {
  return (
    <div className="ch">
      <h2 aria-live="polite">
        {MONTHS[month.getMonth()]} {month.getFullYear()}
      </h2>
      <div className="acts">
        {today && (
          <button type="button" className="btn ghost sm" onClick={today}>
            Today
          </button>
        )}
        <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month">
          <Icon name="left" />
        </button>
        <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Next month">
          <Icon name="right" />
        </button>
      </div>
    </div>
  );
}

function DayList({ day, items, courses }: { day: string | null; items: Assignment[]; courses: Course[] }) {
  if (!day) return null;
  return (
    <div className="day-list" aria-live="polite">
      <h3>{shortDate(day)}</h3>
      {items.length ? (
        <ul className="lst">
          {items.map((a) => (
            <li key={a.id}>
              <span className={a.status === "done" ? "done-text" : undefined}>{a.title}</span>
              <span className="m">{courses.find((c) => c.id === a.course_id)?.code}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">Nothing due.</p>
      )}
    </div>
  );
}

const SHORT = ["M", "T", "W", "T", "F", "S", "S"];
const LONG = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Small month view for the dashboard: navy days have work due; tap a day to list it. */
export function MiniCalendar({ now, assignments, courses }: { now: Date; assignments: Assignment[]; courses: Course[] }) {
  const { grid, ...g } = useMonthGrid(now);
  const due = dueByDay(assignments);
  return (
    <div>
      <MonthNav month={g.month} shift={g.shift} />
      <div className="cal" ref={grid} role="group" aria-label="Days. Use the arrow keys to move between days.">
        {SHORT.map((d, i) => (
          <span className="hd" key={i} aria-hidden>
            {d}
          </span>
        ))}
        {g.days.map((d, i) => {
          const k = g.keys[i];
          const open = (due.get(k) ?? []).filter((a) => a.status !== "done").length;
          const cls = [d.getMonth() !== g.month.getMonth() && "out", k === g.todayKey ? (open ? "today has-due" : "today") : open ? "due" : ""].filter(Boolean).join(" ");
          return (
            <button
              key={k}
              data-k={k}
              type="button"
              className={cls}
              tabIndex={k === g.active ? 0 : -1}
              aria-pressed={g.selected === k}
              aria-current={k === g.todayKey ? "date" : undefined}
              aria-label={`${shortDate(k)}${open ? `, ${open} due` : ""}`}
              onKeyDown={(e) => g.onKeyDown(e, k)}
              onClick={() => g.setSelected(g.selected === k ? null : k)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <div style={{ marginTop: 10 }}>{g.selected ? <DayList day={g.selected} items={due.get(g.selected) ?? []} courses={courses} /> : <p className="note">Navy days have work due. Tap a day to see it.</p>}</div>
    </div>
  );
}

/** Full month view: titles on each day on wide screens, colored dots on phones. Tap a day for its list. */
export function MonthCalendar({ now, assignments, courses }: { now: Date; assignments: Assignment[]; courses: Course[] }) {
  const { grid, ...g } = useMonthGrid(now);
  const due = dueByDay(assignments);
  const color = (id: string) => courses.find((c) => c.id === id)?.color ?? "#1f3a5f";
  return (
    <div>
      <MonthNav month={g.month} shift={g.shift} today={g.today} />
      <div className="cal big" ref={grid} role="group" aria-label="Days. Use the arrow keys to move between days.">
        {LONG.map((d) => (
          <span className="hd" key={d} aria-hidden>
            <span className="long">{d}</span>
            <span className="short">{d[0]}</span>
          </span>
        ))}
        {g.days.map((d, i) => {
          const k = g.keys[i];
          const list = due.get(k) ?? [];
          return (
            <button
              key={k}
              data-k={k}
              type="button"
              className={["day", d.getMonth() !== g.month.getMonth() && "out", k === g.todayKey && "today"].filter(Boolean).join(" ")}
              tabIndex={k === g.active ? 0 : -1}
              aria-pressed={g.selected === k}
              aria-current={k === g.todayKey ? "date" : undefined}
              aria-label={`${shortDate(k)}: ${list.length ? list.map((a) => a.title + (a.status === "done" ? " (done)" : "")).join(", ") : "nothing due"}`}
              onKeyDown={(e) => g.onKeyDown(e, k)}
              onClick={() => g.setSelected(g.selected === k ? null : k)}
            >
              <span className="n">{d.getDate()}</span>
              {list.map((a) => {
                const bg = color(a.course_id);
                return (
                  <span key={a.id} className={`it${a.status === "done" ? " done" : ""}`} style={{ background: bg, color: textOn(bg) }} title={a.title}>
                    {a.title}
                  </span>
                );
              })}
            </button>
          );
        })}
      </div>
      <DayList day={g.selected} items={g.selected ? (due.get(g.selected) ?? []) : []} courses={courses} />
    </div>
  );
}
