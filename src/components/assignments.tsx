"use client";

import { useState } from "react";
import { useData } from "@/lib/data";
import { relativeDay, shortDate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { formatGrade, isExam, isOverdue, MAX_POINTS, parseGrade, sortAssignments } from "@/lib/stats";
import { useToast } from "@/lib/toast";
import type { Assignment, AssignmentStatus, Course } from "@/lib/types";
import { ConfirmButton } from "./confirm-button";
import { Icon } from "./icon";

export function CourseChip({ course }: { course?: Course }) {
  return (
    <span className="chip">
      <i style={{ background: course?.color ?? "var(--mute)" }} />
      {course?.code ?? "Class"}
    </span>
  );
}

export function Tags({ a, now }: { a: Assignment; now: Date }) {
  const late = isOverdue(a, now);
  return (
    <>
      {isExam(a.title) && <span className="chip exam">Exam</span>}
      {late && <span className="chip late">Overdue</span>}
    </>
  );
}

/** One line in a "coming up" list. */
export function AssignmentLine({ a, course, now }: { a: Assignment; course?: Course; now: Date }) {
  return (
    <li>
      <span className="acts" style={{ gap: 6 }}>
        {course && <CourseChip course={course} />}
        <span>{a.title}</span>
        <Tags a={a} now={now} />
      </span>
      <span className="m">{a.due_date ? `${shortDate(a.due_date)} · ${relativeDay(a.due_date, now)}` : "No date"}</span>
    </li>
  );
}

const STATUS: [AssignmentStatus, string][] = [
  ["todo", "To do"],
  ["doing", "In progress"],
  ["done", "Done"],
];

function GradeInput({ a }: { a: Assignment }) {
  const { saveAssignment } = useData();
  const toast = useToast();
  const [value, setValue] = useState(formatGrade(a));
  const [error, setError] = useState("");
  const [shown, setShown] = useState(formatGrade(a));
  // Keep the box in step when the stored grade changes elsewhere.
  if (formatGrade(a) !== shown) {
    setShown(formatGrade(a));
    setValue(formatGrade(a));
  }
  const commit = () => {
    if (value === formatGrade(a)) return setError("");
    const g = parseGrade(value, a.points);
    if (g && "error" in g) return setError(g.error);
    setError("");
    if (g && g.points > 0 && g.score > g.points) toast(`That's more than the ${Math.round(g.points * 100) / 100} points this is worth, so it's saved as extra credit.`);
    saveAssignment({ ...a, score: g ? g.score : null, points: g ? g.points : a.points, status: g && a.status !== "done" ? "done" : a.status });
  };
  return (
    <span style={{ display: "grid", gap: 2 }}>
      <input aria-label={`Grade for ${a.title}`} value={value} onChange={(e) => setValue(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()} placeholder="Score" title="Type a grade like 18/20, 90% or 18" style={{ maxWidth: 110 }} aria-invalid={!!error} />
      {error && <span className="err" style={{ fontSize: 12 }}>{error}</span>}
    </span>
  );
}

/** Editable table of a class's assignments and exams. */
export function AssignmentTable({ list, now }: { list: Assignment[]; now: Date }) {
  const { saveAssignment, deleteAssignment } = useData();
  if (!list.length) return <p className="empty">No assignments yet. Add one below.</p>;
  return (
    <table className="stack" role="table">
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader">Title</th>
          <th role="columnheader">Due</th>
          <th role="columnheader">Points</th>
          <th role="columnheader">Status</th>
          <th role="columnheader">Grade</th>
          <th role="columnheader">
            <span className="sr-only">Delete</span>
          </th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        {sortAssignments(list).map((a) => (
          <tr role="row" key={a.id}>
            <td role="cell" data-label="Title">
              <span className="acts" style={{ gap: 6 }}>
                {a.title}
                <Tags a={a} now={now} />
              </span>
            </td>
            <td role="cell" data-label="Due">
              {a.due_date ? (
                <>
                  {shortDate(a.due_date)} <span className="note">{relativeDay(a.due_date, now)}</span>
                </>
              ) : (
                <span className="note">No date</span>
              )}
            </td>
            <td role="cell" data-label="Points">{a.points ?? ""}</td>
            <td role="cell" data-label="Status">
              <select aria-label={`Status of ${a.title}`} value={a.status} onChange={(e) => saveAssignment({ ...a, status: e.target.value as AssignmentStatus })}>
                {STATUS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </td>
            <td role="cell" data-label="Grade">
              <GradeInput key={a.id} a={a} />
            </td>
            <td role="cell" data-label="">
              <ConfirmButton className="btn danger sm" confirmText="Delete?" ariaLabel={`Delete ${a.title}`} onConfirm={() => deleteAssignment(a.id)}>
                <Icon name="trash" />
              </ConfirmButton>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AddAssignment({ courseId }: { courseId: string }) {
  const { saveAssignment } = useData();
  return (
    <form
      className="card form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const title = String(f.get("title") ?? "").trim();
        if (!title) return;
        const pts = String(f.get("points") ?? "");
        saveAssignment({ id: newId(), course_id: courseId, title, due_date: String(f.get("due") || "") || null, points: pts === "" ? null : Number(pts), score: null, status: "todo", source: "manual", external_id: null });
        e.currentTarget.reset();
        (e.currentTarget.elements.namedItem("title") as HTMLInputElement).focus();
      }}
    >
      <h2>Add an assignment or exam</h2>
      <label>
        Title
        <input name="title" required maxLength={300} placeholder="Problem set 4" />
      </label>
      <div className="two">
        <label>
          Due date
          <input type="date" name="due" />
        </label>
        <label>
          Points
          <input type="number" name="points" min={0} max={MAX_POINTS} step="any" />
        </label>
      </div>
      <div>
        <button className="btn">
          <Icon name="plus" />
          Add
        </button>
      </div>
    </form>
  );
}
