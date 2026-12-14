"use client";

import { useRef, useState } from "react";
import { HBar } from "@/components/charts";
import { CourseChip } from "@/components/assignments";
import { ConfirmButton } from "@/components/confirm-button";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/shell";
import { useData } from "@/lib/data";
import { MONTHS, dateKey, formatClock, parseDateKey } from "@/lib/dates";
import { useNow } from "@/lib/hooks/use-now";
import { newId } from "@/lib/ids";
import { formatHours, plural, totalHours, weekHours } from "@/lib/stats";
import { display, isIdle } from "@/lib/timer";
import { useTimer } from "@/lib/timer-context";
import { useToast } from "@/lib/toast";

export default function StudyPage() {
  const { data, logSession, deleteSession } = useData();
  const t = useTimer();
  const now = useNow();
  const toast = useToast();
  // Guards against a double click logging the same time twice.
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const { courses, sessions } = data;
  const s = t.state;
  const perCourse = courses.map((c) => ({ c, week: weekHours(sessions, now, 0, c.id), all: totalHours(sessions, c.id) }));
  const max = Math.max(1, ...perCourse.map((x) => x.all));
  const recent = [...sessions].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at)).slice(0, 50);

  return (
    <>
      <PageHeader title="Study time" sub={`${plural(formatHours(weekHours(sessions, now)), "hour")} this week · ${plural(formatHours(totalHours(sessions)), "hour")} logged`} />
      <div className="grid row-eq">
        <div className="card">
          <div className="two">
            <label>
              Class
              <select value={s.courseId ?? ""} onChange={(e) => t.setCourse(e.target.value)} disabled={s.running || !courses.length}>
                {!courses.length && <option value="">Add a class first</option>}
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mode
              <select value={s.mode} onChange={(e) => t.setMode(e.target.value as "stopwatch" | "pomodoro")} disabled={!isIdle(s)}>
                <option value="stopwatch">Stopwatch</option>
                <option value="pomodoro">Pomodoro 25 / 5</option>
              </select>
            </label>
          </div>
          <div className="timer-big" role="timer" aria-label="Study timer">
            {formatClock(display(s, t.now))}
          </div>
          <p className="phase">
            {s.mode === "pomodoro" ? (s.phase === "focus" ? "Focus block" : "Break · not logged") : "Counting up"}
            {!s.running && !isIdle(s) ? " · paused" : ""}
          </p>
          <div className="acts" style={{ justifyContent: "center" }}>
            {s.running ? (
              <button className="btn navy" onClick={t.pause}>
                <Icon name="pause" />
                Pause
              </button>
            ) : (
              <button className="btn" onClick={() => t.start()} disabled={!courses.length}>
                <Icon name="play" />
                {isIdle(s) ? "Start" : "Resume"}
              </button>
            )}
            <button className="btn ghost" onClick={t.stop} disabled={isIdle(s)}>
              <Icon name="stop" />
              Stop and log
            </button>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginBottom: 10 }}>Hours by class</h2>
          {perCourse.length ? perCourse.map((x) => <HBar key={x.c.id} label={x.c.code} value={x.all} max={max} color={x.c.color} />) : <p className="empty">No classes yet.</p>}
          <p className="note" style={{ marginTop: 6 }}>
            Bars show all logged time. This week: {perCourse.map((x) => `${x.c.code} ${formatHours(x.week)} h`).join(" · ") || "none"}
          </p>
          <form
            className="form"
            style={{ marginTop: 18 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const course = String(f.get("course") ?? "");
              const day = String(f.get("day") ?? "");
              const minutes = Math.round(Number(f.get("minutes")));
              if (saving.current || !course || !day || !(minutes >= 1 && minutes <= 1440)) return;
              const d = parseDateKey(day);
              d.setHours(12);
              saving.current = true;
              setBusy(true);
              (e.currentTarget.elements.namedItem("note") as HTMLInputElement).value = "";
              logSession({ id: newId(), course_id: course, started_at: d.toISOString(), minutes, mode: "manual", note: String(f.get("note") ?? "").trim().slice(0, 300) }).then((ok) => {
                if (ok) toast(`Logged ${minutes} min.`);
                // Local saves finish at once, so hold the button briefly to absorb the second click.
                setTimeout(() => {
                  saving.current = false;
                  setBusy(false);
                }, 800);
              });
            }}
          >
            <h2>Log time by hand</h2>
            <div className="two">
              <label>
                Class
                <select name="course" required defaultValue={courses[0]?.id}>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date
                <input type="date" name="day" defaultValue={dateKey(now)} max={dateKey(now)} required />
              </label>
              <label>
                Minutes
                <input type="number" name="minutes" min={1} max={1440} defaultValue={45} required />
              </label>
            </div>
            <label>
              Note
              <input name="note" maxLength={300} placeholder="Optional, e.g. library, chapter 5" />
            </label>
            <div>
              <button className="btn" disabled={!courses.length || busy}>
                <Icon name="plus" />
                Log time
              </button>
            </div>
          </form>
        </div>
      </div>

      <section className="card" style={{ marginTop: 20 }}>
        <h2 style={{ marginBottom: 8 }}>Recent sessions</h2>
        {recent.length ? (
          <table className="stack" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">When</th>
                <th role="columnheader">Class</th>
                <th role="columnheader">Minutes</th>
                <th role="columnheader">How</th>
                <th role="columnheader">Note</th>
                <th role="columnheader">
                  <span className="sr-only">Delete</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {recent.map((x) => {
                const d = new Date(x.started_at);
                return (
                  <tr role="row" key={x.id}>
                    <td role="cell" data-label="When">
                      {MONTHS[d.getMonth()]} {d.getDate()}
                      {x.mode !== "manual" && `, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
                    </td>
                    <td role="cell" data-label="Class">
                      <CourseChip course={courses.find((c) => c.id === x.course_id)} />
                    </td>
                    <td role="cell" data-label="Minutes">{x.minutes}</td>
                    <td role="cell" data-label="How">{x.mode === "manual" ? "Logged by hand" : x.mode === "pomodoro" ? "Pomodoro" : "Stopwatch"}</td>
                    <td role="cell" data-label="Note">{x.note}</td>
                    <td role="cell" data-label="">
                      <ConfirmButton confirmText="Delete?" ariaLabel="Delete session" onConfirm={() => deleteSession(x.id)}>
                        <Icon name="trash" />
                      </ConfirmButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="empty">No sessions yet. Start the timer, or log time by hand.</p>
        )}
      </section>
    </>
  );
}
