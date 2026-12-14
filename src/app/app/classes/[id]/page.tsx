"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AddAssignment, AssignmentTable } from "@/components/assignments";
import { HBar } from "@/components/charts";
import { CourseForm } from "@/components/course-form";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/shell";
import { useData } from "@/lib/data";
import { MONTHS, shortDate, weekStart } from "@/lib/dates";
import { useNow } from "@/lib/hooks/use-now";
import { useTimer } from "@/lib/timer-context";
import { courseGrade, formatHours, overdue, plural, totalHours, unitWord, upcoming, weekHours } from "@/lib/stats";

export default function ClassPage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useData();
  const timer = useTimer();
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const c = data.courses.find((x) => x.id === id);
  const { prefer } = timer;
  const exists = !!c;
  // An idle timer follows the class being viewed, so the header timer starts it.
  useEffect(() => {
    if (exists) prefer(id);
  }, [exists, id, prefer]);

  if (!c)
    return (
      <div className="card empty">
        <h2>Class not found</h2>
        <p style={{ margin: "8px 0 16px" }}>It may have been deleted.</p>
        <Link className="btn" href="/app">
          Back to home
        </Link>
      </div>
    );

  const list = data.assignments.filter((a) => a.course_id === c.id);
  const grade = courseGrade(data.assignments, c.id);
  const next = upcoming(data.assignments, now, 365, c.id)[0];
  const late = overdue(data.assignments, now, c.id);
  const weeks = Array.from({ length: 8 }, (_, i) => ({ start: weekStart(now, i - 7), h: weekHours(data.sessions, now, i - 7, c.id) }));
  const maxWeek = Math.max(1, ...weeks.map((w) => w.h));
  const running = timer.state.running && timer.state.courseId === c.id;

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="eyebrow">
            <i style={{ background: c.color }} />
            {[c.code, c.instructor, c.schedule].filter(Boolean).join(" · ")}
          </span>
        }
        title={c.name}
      />
      <div className="grid">
        <div className="grid kpis">
          <div className="card kpi dark">
            <div className="h">
              This week <Icon name="clock" />
            </div>
            <div className="v">
              {formatHours(weekHours(data.sessions, now, 0, c.id))}
              <small>{unitWord(formatHours(weekHours(data.sessions, now, 0, c.id)), "hour")}</small>
            </div>
            <div className="foot">{plural(formatHours(totalHours(data.sessions, c.id)), "hour")} in total</div>
          </div>
          <div className="card kpi">
            <div className="h">
              Current grade <Icon name="star" />
            </div>
            <div className="v">{grade ? `${grade.percent}%` : "–"}</div>
            <div className="foot">{grade ? `${grade.earned} of ${grade.possible} points` : "Add grades below"}</div>
          </div>
          <div className="card kpi">
            <div className="h">
              Next due <Icon name="cal" />
            </div>
            <div className="v" style={{ fontSize: 22 }}>
              {next ? shortDate(next.due_date!) : "–"}
            </div>
            <div className="foot">{next ? next.title : "Nothing scheduled"}</div>
          </div>
          <div className="card kpi">
            <div className="h">
              Work done <Icon name="check" />
            </div>
            <div className="v">
              {list.filter((a) => a.status === "done").length}
              <small>of {list.length}</small>
            </div>
            <div className="foot">{late.length ? `${late.length} overdue` : "Nothing overdue"}</div>
          </div>
        </div>

        <div className="grid row-eq">
          <div className="card">
            <div className="ch">
              <h2>Weekly hours</h2>
              <button className="btn sm" onClick={() => (running ? timer.pause() : timer.start(c.id))} disabled={timer.state.running && !running}>
                <Icon name={running ? "pause" : "play"} />
                {running ? "Pause timer" : "Study now"}
              </button>
            </div>
            {weeks.map((w) => (
              <HBar key={w.start.getTime()} label={`${MONTHS[w.start.getMonth()]} ${w.start.getDate()}`} value={w.h} max={maxWeek} color={c.color} />
            ))}
          </div>
          <div className="card">
            <h2 style={{ marginBottom: 8 }}>Class info</h2>
            <ul className="lst">
              <li>
                <span>Instructor</span>
                <span className="m">{c.instructor || "–"}</span>
              </li>
              <li>
                <span>Meets</span>
                <span className="m">{c.schedule || "–"}</span>
              </li>
              {c.canvas_url && /^https:\/\//.test(c.canvas_url) && (
                <li>
                  <span>Canvas</span>
                  <a className="m" href={c.canvas_url} target="_blank" rel="noopener noreferrer">
                    Open in Canvas
                  </a>
                </li>
              )}
            </ul>
            <div className="acts" style={{ marginTop: 12 }}>
              <button className="btn sm ghost" onClick={() => setEditing(true)}>
                <Icon name="edit" />
                Edit class
              </button>
            </div>
          </div>
        </div>

        <section className="card">
          <h2 style={{ marginBottom: 10 }}>Assignments and exams</h2>
          <AssignmentTable list={list} now={now} />
        </section>
        <AddAssignment courseId={c.id} />
      </div>
      {editing && <CourseForm course={c} onClose={() => setEditing(false)} />}
    </>
  );
}
