"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useData } from "@/lib/data";
import { newId } from "@/lib/ids";
import { COURSE_COLORS, type Course } from "@/lib/types";
import { ConfirmButton } from "./confirm-button";
import { Modal } from "./modal";

/** Add or edit a class. Deleting is offered when editing. */
export function CourseForm({ course, onClose }: { course?: Course; onClose: () => void }) {
  const { data, saveCourse, deleteCourse } = useData();
  const router = useRouter();
  const [error, setError] = useState("");
  const color = course?.color ?? COURSE_COLORS[data.courses.length % COURSE_COLORS.length];

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const link = s("canvas_url");
    if (link && !/^https:\/\/\S+$/.test(link)) {
      setError("The Canvas link should start with https://");
      return;
    }
    const row: Course = {
      id: course?.id ?? newId(),
      code: s("code"),
      name: s("name"),
      instructor: s("instructor"),
      schedule: s("schedule"),
      color: /^#[0-9a-fA-F]{6}$/.test(s("color")) ? s("color") : color,
      canvas_url: link || null,
      canvas_course_id: course?.canvas_course_id ?? null,
    };
    onClose();
    const ok = await saveCourse(row);
    if (ok && !course) router.push(`/app/classes/${row.id}`);
  }

  return (
    <Modal title={course ? "Edit class" : "Add a class"} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="two">
          <label>
            Course code
            <input name="code" defaultValue={course?.code} placeholder="ACC 222" required maxLength={40} />
          </label>
          <label>
            Color
            <input type="color" name="color" defaultValue={color} />
          </label>
        </div>
        <label>
          Class name
          <input name="name" defaultValue={course?.name} placeholder="Managerial Accounting" required maxLength={160} />
        </label>
        <div className="two">
          <label>
            Instructor
            <input name="instructor" defaultValue={course?.instructor} maxLength={120} />
          </label>
          <label>
            Meets
            <input name="schedule" defaultValue={course?.schedule} placeholder="Mon/Wed 10:05" maxLength={120} />
          </label>
        </div>
        <label>
          Canvas link (optional)
          <input name="canvas_url" type="url" defaultValue={course?.canvas_url ?? ""} placeholder="https://school.instructure.com/courses/12345" />
        </label>
        {error && <p className="err">{error}</p>}
        <div className="acts">
          <button className="btn">Save</button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          {course && (
            <span style={{ marginLeft: "auto" }}>
              <ConfirmButton
                confirmText="Delete class and all its work?"
                onConfirm={async () => {
                  onClose();
                  router.push("/app");
                  await deleteCourse(course.id);
                }}
              >
                Delete class
              </ConfirmButton>
            </span>
          )}
        </div>
      </form>
    </Modal>
  );
}
