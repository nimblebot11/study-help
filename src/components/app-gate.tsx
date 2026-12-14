"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { DataProvider, useData } from "@/lib/data";
import { localStore } from "@/lib/store/local-store";
import { supabaseStore } from "@/lib/store/supabase-store";
import { supabase } from "@/lib/supabase";
import type { LogEntry } from "@/lib/timer";
import { TimerProvider, useTimer } from "@/lib/timer-context";
import { emptyProfile } from "@/lib/types";
import { Modal } from "./modal";
import { Shell } from "./shell";

/**
 * Everything under /app: requires a signed-in student (or local mode), loads their data,
 * and renders only in the browser, since every screen shows private, time-based data.
 */
export function AppGate({ children }: { children: ReactNode }) {
  const { auth } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (auth.status === "signed-out") router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [auth.status, path, router]);

  const userId = auth.status === "signed-in" ? auth.userId : null;
  const local = auth.status === "signed-in" && auth.local;
  const store = useMemo(() => (!userId ? null : local ? localStore() : supabaseStore(supabase(), userId)), [userId, local]);

  if (!mounted || !store || !userId) return <div className="loading">Loading…</div>;

  return (
    <DataProvider key={userId} store={store} initial={{ profile: emptyProfile(userId), courses: [], assignments: [], sessions: [] }}>
      <Loaded userId={userId}>{children}</Loaded>
    </DataProvider>
  );
}

function Loaded({ userId, children }: { userId: string; children: ReactNode }) {
  const { status, reload } = useData();
  if (status.kind === "loading") return <div className="loading">Loading your semester…</div>;
  if (status.kind === "error")
    return (
      <div className="loading">
        <p>We couldn&apos;t load your data. Check your connection.</p>
        <p className="note" style={{ margin: "8px 0 16px" }}>
          {status.message}
        </p>
        <button className="btn" onClick={reload}>
          Try again
        </button>
      </div>
    );
  return (
    <TimerProvider userId={userId}>
      <Shell>{children}</Shell>
      <LongSessionCheck />
    </TimerProvider>
  );
}

/** Asks before logging a very long stopwatch session (usually a timer left running). */
function LongSessionCheck() {
  const { pending, confirmPending } = useTimer();
  if (!pending) return null;
  // Keyed on the session, so the form starts fresh for each one.
  return <LongSessionForm key={`${pending.courseId}:${pending.startedAt}:${pending.minutes}`} pending={pending} onDone={confirmPending} />;
}

const MAX_SESSION_MIN = 1440;

function LongSessionForm({ pending, onDone }: { pending: LogEntry; onDone(minutes: number | null): void }) {
  const [minutes, setMinutes] = useState(String(Math.min(MAX_SESSION_MIN, pending.minutes)));
  const hours = Math.round((pending.minutes / 60) * 10) / 10;
  return (
    <Modal title="Log this session?" onClose={() => onDone(null)}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          onDone(Number(minutes));
        }}
      >
        <p>
          The timer ran for {hours} hours. If it was left running, fix the minutes before logging.
          {pending.minutes > MAX_SESSION_MIN && ` One session can be at most ${MAX_SESSION_MIN} minutes (24 hours), so it starts at that.`}
        </p>
        <label>
          Minutes studied
          <input type="number" min={1} max={MAX_SESSION_MIN} value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
        </label>
        <div className="acts">
          <button className="btn">Log it</button>
          <button type="button" className="btn ghost" onClick={() => onDone(null)}>
            Don&apos;t log
          </button>
        </div>
      </form>
    </Modal>
  );
}
