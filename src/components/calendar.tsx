"use client";

import { useState } from "react";
import { MONTHS, dateKey, monthGrid, shortDate } from "@/lib/dates";
import type { Assignment, Course } from "@/lib/types";
import { Icon } from "./icon";

function useMonth(now: Date) {
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const today = () => setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  return { month, shift, today };
}

function dueByDay(assignments: Assignment[]) {
  const m = new Map<string, Assignment[]>();
  for (const a of assignments) if (a.due_date) m.set(a.due_date, [...(m.get(a.due_date) ?? []), a]);
  return m;
}

function MonthNav({ month, shift, today }: { month: Date; shift: (n: number) => void; today?: () => void }) {
  return (
    <div className="ch">
      <h3>
        {MONTHS[month.getMonth()]} {month.getFullYear()}
      </h3>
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

/** Small month view for the dashboard: navy days have work due; tap a day to list it. */
export function MiniCalendar({ now, assignments, courses }: { now: Date; assignments: Assignment[]; courses: Course[] }) {
  const { month, shift } = useMonth(now);
  const [selected, setSelected] = useState<string | null>(null);
  const due = dueByDay(assignments);
  const todayKey = dateKey(now);
  const items = selected ? (due.get(selected) ?? []) : [];
  return (
    <div>
      <MonthNav month={month} shift={shift} />
      <div className="cal">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span className="hd" key={i} aria-hidden>
            {d}
          </span>
        ))}
        {monthGrid(month).map((d) => {
          const k = dateKey(d);
          const open = (due.get(k) ?? []).filter((a) => a.status !== "done").length;
          const cls = [d.getMonth() !== month.getMonth() && "out", k === todayKey ? "today" : open ? "due" : ""].filter(Boolean).join(" ");
          return (
            <button key={k} type="button" className={cls} aria-pressed={selected === k} aria-label={`${shortDate(k)}${open ? `, ${open} due` : ""}`} onClick={() => setSelected(selected === k ? null : k)}>
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <div style={{ marginTop: 10 }}>
        {!selected ? (
          <p className="note">Navy days have work due. Tap a day to see it.</p>
        ) : items.length ? (
          <ul className="lst">
            {items.map((a) => (
              <li key={a.id}>
                <span>{a.title}</span>
                <span className="m">{courses.find((c) => c.id === a.course_id)?.code}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">Nothing due {shortDate(selected)}.</p>
        )}
      </div>
    </div>
  );
}

/** Full month view with each item written on its day. */
export function MonthCalendar({ now, assignments, courses }: { now: Date; assignments: Assignment[]; courses: Course[] }) {
  const { month, shift, today } = useMonth(now);
  const due = dueByDay(assignments);
  const todayKey = dateKey(now);
  const color = (id: string) => courses.find((c) => c.id === id)?.color ?? "var(--navy)";
  return (
    <div>
      <MonthNav month={month} shift={shift} today={today} />
      <div className="cal big">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span className="hd" key={d}>
            {d}
          </span>
        ))}
        {monthGrid(month).map((d) => {
          const k = dateKey(d);
          const list = due.get(k) ?? [];
          return (
            <div key={k} className={["day", d.getMonth() !== month.getMonth() && "out", k === todayKey && "today"].filter(Boolean).join(" ")} aria-label={`${shortDate(k)}: ${list.length ? list.map((a) => a.title).join(", ") : "nothing due"}`}>
              <span>{d.getDate()}</span>
              {list.map((a) => (
                <span key={a.id} className={`it${a.status === "done" ? " done" : ""}`} style={{ background: color(a.course_id) }}>
                  {a.title}
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
