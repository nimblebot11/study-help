import { beforeEach, describe, expect, it } from "vitest";
import { localStore } from "@/lib/store/local-store";
import type { Assignment, Course, StudySession } from "@/lib/types";

class MemoryStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

const course: Course = { id: "c1", code: "ACC 222", name: "Accounting", instructor: "", schedule: "", color: "#f5a524", canvas_url: null, canvas_course_id: null };
const hw: Assignment = { id: "a1", course_id: "c1", title: "HW", due_date: "2027-02-03", points: 20, score: null, status: "todo", source: "manual", external_id: null };
const ses: StudySession = { id: "s1", course_id: "c1", started_at: new Date().toISOString(), minutes: 30, mode: "manual", note: "" };

describe("local store", () => {
  beforeEach(() => { (globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage(); });

  it("starts empty with a default profile", async () => {
    const s = await localStore().load();
    expect(s.courses).toEqual([]);
    expect(s.profile.weekly_goal_hours).toBe(15);
  });
  it("saves, updates and reloads rows", async () => {
    const st = localStore();
    await st.upsert("courses", course);
    await st.upsert("courses", { ...course, name: "Managerial Accounting" });
    await st.upsert("assignments", hw);
    await st.upsert("study_sessions", ses);
    const s = await localStore().load();
    expect(s.courses).toHaveLength(1);
    expect(s.courses[0].name).toBe("Managerial Accounting");
    expect(s.assignments[0].title).toBe("HW");
    expect(s.sessions[0].minutes).toBe(30);
  });
  it("deleting a class deletes its assignments and study time", async () => {
    const st = localStore();
    await st.upsert("courses", course);
    await st.upsert("assignments", hw);
    await st.upsert("study_sessions", ses);
    await st.remove("courses", "c1");
    const s = await st.load();
    expect([s.courses.length, s.assignments.length, s.sessions.length]).toEqual([0, 0, 0]);
  });
  it("survives corrupt saved data", async () => {
    localStorage.setItem("studyhelp:local:v1", "{not json");
    expect((await localStore().load()).courses).toEqual([]);
  });
  it("survives wrong-shaped saved data", async () => {
    localStorage.setItem("studyhelp:local:v1", JSON.stringify({ profile: [1], courses: {}, assignments: "x", study_sessions: [null, 3, { id: 5 }, ses] }));
    const s = await localStore().load();
    expect(s.courses).toEqual([]);
    expect(s.assignments).toEqual([]);
    expect(s.sessions).toEqual([ses]);
    expect(s.profile.weekly_goal_hours).toBe(15);
    localStorage.setItem("studyhelp:local:v1", "null");
    expect((await localStore().load()).courses).toEqual([]);
  });
});
