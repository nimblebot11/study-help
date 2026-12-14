"use client";

import Link from "next/link";
import { useState } from "react";
import { Donut, WeekBars, WeeklyAreas } from "@/components/charts";
import { MiniCalendar } from "@/components/calendar";
import { CourseForm } from "@/components/course-form";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/shell";
import { AssignmentLine, CourseChip } from "@/components/assignments";
import { useData } from "@/lib/data";
import { MONTHS, shortDate, weekStart } from "@/lib/dates";
import { useNow } from "@/lib/hooks/use-now";
import { courseGrade, dailyHours, formatHours, overdue, streakDays, termStatus, unitWord, upcoming, weekHours } from "@/lib/stats";

export default function Dashboard() {
  const { data } = useData();
  const now = useNow();
  const [adding, setAdding] = useState(false);
  const { profile, courses, assignments, sessions } = data;

  const thisWeek = dailyHours(sessions, now, 0);
  const lastWeek = dailyHours(sessions, now, -1);
  const total = thisWeek.reduce((a, b) => a + b, 0);
  const goal = profile.weekly_goal_hours || 15;
  const soon = upcoming(assignments, now, 14);
  const late = overdue(assignments, now);
  const dueThisWeek = upcoming(assignments, now, 6).length;
  const term = termStatus(profile, now);
  const ws = weekStart(now);
  const weekStarts = Array.from({ length: 8 }, (_, i) => weekStart(now, i - 7));

  const title = term.kind === "during" ? `Week ${term.week}${term.totalWeeks ? ` of ${term.totalWeeks}` : ""}` : `Week of ${MONTHS[ws.getMonth()]} ${ws.getDate()}`;
  const lead = term.kind === "before" ? `Semester starts ${shortDate(term.start)} · ${term.days} day${term.days === 1 ? "" : "s"} to go` : undefined;

  if (!courses.length) return <Welcome onAdd={() => setAdding(true)} adding={adding} onClose={() => setAdding(false)} />;

  return (
    <>
      <PageHeader doc="Home" title={title} lead={lead} sub={`${formatHours(total)} of ${goal} study ${unitWord(goal, "hour")} this week · ${soon.length} due in the next two weeks`} />
      <div className="grid">
        <div className="grid kpis">
          <div className="card kpi dark">
            <div className="h">
              Studied this week <Icon name="clock" />
            </div>
            <div className="v">
              {formatHours(total)}
              <small>{unitWord(formatHours(total), "hour")}</small>
            </div>
          </div>
          <div className="card kpi">
            <div className="h">
              Due this week <Icon name="list" />
            </div>
            <div className="v">{dueThisWeek}</div>
            <div className="foot">{late.length ? `${late.length} overdue` : "Nothing overdue"}</div>
          </div>
          <div className="card kpi">
            <div className="h">
              Weekly goal <Icon name="check" />
            </div>
            <div className="v">
              {Math.min(999, Math.round((total / goal) * 100))}
              <small>%</small>
            </div>
            <div className="foot">{goal} {unitWord(goal, "hour")} a week</div>
          </div>
          <div className="card kpi">
            <div className="h">
              Study streak <Icon name="flame" />
            </div>
            <div className="v">
              {streakDays(sessions, now)}
              <small>days</small>
            </div>
          </div>
        </div>

        <div className="grid row2">
          <div className="card fill">
            <div className="ch">
              <h2>Hours by day</h2>
              <div className="legend">
                <span>
                  <i style={{ background: "var(--acc)" }} />
                  This week
                </span>
                <span>
                  <i style={{ background: "var(--bar2)" }} />
                  Last week
                </span>
              </div>
              <Link className="btn sm" href="/app/study">
                Start session
              </Link>
            </div>
            <WeekBars thisWeek={thisWeek} lastWeek={lastWeek} />
          </div>
          <div className="card">
            <h2>Weekly goal</h2>
            <Donut percent={(total / goal) * 100} />
            <ul className="lst">
              {courses.map((c) => (
                <li key={c.id}>
                  <CourseChip course={c} />
                  <span className="m">{formatHours(weekHours(sessions, now, 0, c.id))} h</span>
                </li>
              ))}
            </ul>
            <div className="acts" style={{ justifyContent: "center", marginTop: 10 }}>
              <Link className="btn sm" href="/app/settings">
                Change goal
              </Link>
            </div>
          </div>
        </div>

        <div className="grid row3">
          <div className="card fill">
            <div className="ch">
              <h2>Weekly hours by class, last 8 weeks</h2>
              <div className="legend">
                {courses.map((c) => (
                  <span key={c.id}>
                    <i style={{ background: c.color }} />
                    {c.code}
                  </span>
                ))}
              </div>
            </div>
            <WeeklyAreas weekStarts={weekStarts} series={courses.map((c) => ({ id: c.id, color: c.color, label: c.code, values: weekStarts.map((_, i) => weekHours(sessions, now, i - 7, c.id)) }))} />
          </div>
          <div className="card">
            <MiniCalendar now={now} assignments={assignments} courses={courses} />
          </div>
        </div>

        <div className="card">
          <div className="ch">
            <h2>Coming up</h2>
            <Link href="/app/calendar" className="note">
              Calendar
            </Link>
          </div>
          {late.length + soon.length ? (
            <ul className="lst">
              {[...late, ...soon].slice(0, 10).map((a) => (
                <AssignmentLine key={a.id} a={a} course={courses.find((c) => c.id === a.course_id)} now={now} />
              ))}
            </ul>
          ) : (
            <p className="empty">Nothing due in the next two weeks.</p>
          )}
        </div>

        <section>
          <div className="ch">
            <h2>My classes</h2>
            <button className="btn sm ghost" onClick={() => setAdding(true)}>
              <Icon name="plus" />
              Add class
            </button>
          </div>
          <div className="grid courses">
            {courses.map((c) => {
              const next = upcoming(assignments, now, 120, c.id)[0];
              const grade = courseGrade(assignments, c.id);
              return (
                <Link key={c.id} href={`/app/classes/${c.id}`} className="card course-card">
                  <span className="eyebrow" style={{ margin: 0 }}>
                    <i style={{ background: c.color }} />
                    {c.code}
                  </span>
                  <h3>{c.name}</h3>
                  <div className="stats">
                    <span>
                      <b>{formatHours(weekHours(sessions, now, 0, c.id))}</b>h this week
                    </span>
                    <span>
                      <b>{upcoming(assignments, now, 6, c.id).length}</b>due this week
                    </span>
                    <span>
                      <b>{grade ? `${grade.percent}%` : "–"}</b>grade
                    </span>
                    <span>
                      <b>{assignments.filter((a) => a.course_id === c.id && a.status === "done").length}</b>done
                    </span>
                  </div>
                  <span className="note">{next ? `Next: ${next.title} · ${shortDate(next.due_date!)}` : "Nothing due soon"}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
      {adding && <CourseForm onClose={() => setAdding(false)} />}
    </>
  );
}

function Welcome({ onAdd, adding, onClose }: { onAdd: () => void; adding: boolean; onClose: () => void }) {
  return (
    <>
      <PageHeader title="Welcome" sub="Set up your semester in a couple of minutes." />
      <div className="grid row-eq">
        <div className="card">
          <h2 style={{ marginBottom: 12 }}>1. Add your classes</h2>
          <p className="note" style={{ marginBottom: 16 }}>
            Add each class with its code, name and instructor. You can copy them from Canvas.
          </p>
          <button className="btn" onClick={onAdd}>
            <Icon name="plus" />
            Add your first class
          </button>
        </div>
        <div className="card">
          <h2 style={{ marginBottom: 12 }}>2. Set your semester dates and goal</h2>
          <p className="note" style={{ marginBottom: 16 }}>
            With start and end dates the dashboard counts down to the first day, then shows which week you&apos;re in.
          </p>
          <Link className="btn ghost" href="/app/settings">
            Open settings
          </Link>
        </div>
      </div>
      {adding && <CourseForm onClose={onClose} />}
    </>
  );
}
