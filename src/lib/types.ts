// Row shapes match the database (supabase/migrations). Field names stay snake_case end to end.

export type Profile = {
  id: string;
  display_name: string;
  school: string;
  weekly_goal_hours: number;
  term_start: string | null; // YYYY-MM-DD
  term_end: string | null;
};

export type Course = {
  id: string;
  code: string;
  name: string;
  instructor: string;
  schedule: string;
  color: string;
  canvas_url: string | null;
  canvas_course_id: number | null;
  created_at?: string;
};

export type AssignmentStatus = "todo" | "doing" | "done";

export type Assignment = {
  id: string;
  course_id: string;
  title: string;
  due_date: string | null; // YYYY-MM-DD, the student's local date
  points: number | null;
  score: number | null;
  status: AssignmentStatus;
  source: "manual" | "canvas";
  external_id: string | null;
};

export type SessionMode = "stopwatch" | "pomodoro" | "manual";

export type StudySession = {
  id: string;
  course_id: string;
  started_at: string; // ISO timestamp
  minutes: number;
  mode: SessionMode;
  note: string;
};

export type Snapshot = {
  profile: Profile;
  courses: Course[];
  assignments: Assignment[];
  sessions: StudySession[];
};

export const COURSE_COLORS = ["#f5a524", "#8c5fbf", "#3f7fbf", "#e8743b", "#3b8f8f", "#b5651d", "#d4547a", "#7a8aa3"];

export function emptyProfile(id: string): Profile {
  return { id, display_name: "", school: "", weekly_goal_hours: 15, term_start: null, term_end: null };
}
