"use client";

import { AssignmentLine } from "@/components/assignments";
import { MonthCalendar } from "@/components/calendar";
import { PageHeader } from "@/components/shell";
import { useData } from "@/lib/data";
import { useNow } from "@/lib/hooks/use-now";
import { overdue, upcoming } from "@/lib/stats";

export default function CalendarPage() {
  const { data } = useData();
  const now = useNow();
  const late = overdue(data.assignments, now);
  const list = [...late, ...upcoming(data.assignments, now, 30)];
  return (
    <>
      <PageHeader title="Calendar" sub="Every assignment and exam across your classes" />
      <div className="card">
        <MonthCalendar now={now} assignments={data.assignments} courses={data.courses} />
      </div>
      <section className="card" style={{ marginTop: 20 }}>
        <h2 style={{ marginBottom: 8 }}>{late.length ? "Overdue and next 30 days" : "Next 30 days"}</h2>
        {list.length ? (
          <ul className="lst">
            {list.map((a) => (
              <AssignmentLine key={a.id} a={a} course={data.courses.find((c) => c.id === a.course_id)} now={now} />
            ))}
          </ul>
        ) : (
          <p className="empty">Nothing due in the next 30 days.</p>
        )}
      </section>
    </>
  );
}
