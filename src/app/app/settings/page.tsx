"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/shell";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/data";
import { dateKey, isDateKey } from "@/lib/dates";
import { useToast } from "@/lib/toast";
import { APP_NAME } from "@/lib/brand";

export default function SettingsPage() {
  const { data, saveProfile, storeKind } = useData();
  const { auth, signOut } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState("");
  const p = data.profile;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const goal = Number(s("goal"));
    const start = s("term_start");
    const end = s("term_end");
    if (!(goal >= 1 && goal <= 100)) return setError("Weekly goal should be between 1 and 100 hours.");
    if ((start && !isDateKey(start)) || (end && !isDateKey(end))) return setError("Check the semester dates.");
    if (start && end && end < start) return setError("The semester can't end before it starts.");
    setError("");
    const ok = await saveProfile({ ...p, display_name: s("name").slice(0, 80), school: s("school").slice(0, 120), weekly_goal_hours: Math.round(goal * 10) / 10, term_start: start || null, term_end: end || null });
    if (ok) toast("Settings saved.");
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), app: APP_NAME, ...data }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${APP_NAME.toLowerCase().replace(/\s+/g, "-")}-export-${dateKey(new Date())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid row-eq">
        <form className="card form" onSubmit={submit} noValidate>
          <h2>Profile and semester</h2>
          <label>
            Name
            <input name="name" defaultValue={p.display_name} maxLength={80} autoComplete="name" />
          </label>
          <label>
            School or term
            <input name="school" defaultValue={p.school} maxLength={120} placeholder="Miami University · Spring 2027" />
          </label>
          <label>
            Weekly study goal (hours)
            <input name="goal" type="number" min={1} max={100} step={0.1} inputMode="decimal" defaultValue={p.weekly_goal_hours} required />
          </label>
          <div className="two">
            <label>
              Semester starts
              <input name="term_start" type="date" defaultValue={p.term_start ?? ""} />
            </label>
            <label>
              Semester ends
              <input name="term_end" type="date" defaultValue={p.term_end ?? ""} />
            </label>
          </div>
          {error && (
            <p className="err" role="alert">
              {error}
            </p>
          )}
          <div>
            <button className="btn">Save</button>
          </div>
        </form>

        <div className="card form">
          <h2>Account</h2>
          {storeKind === "local" ? (
            <p className="note">Local mode: there are no accounts on this copy of the app, and your data is saved in this browser only.</p>
          ) : (
            <p>
              Signed in as <b>{auth.status === "signed-in" ? auth.email : ""}</b>
            </p>
          )}
          <div className="acts">
            <button className="btn ghost" onClick={exportData}>
              Download my data
            </button>
            {storeKind !== "local" && (
              <button
                className="btn ghost"
                onClick={async () => {
                  await signOut();
                  router.replace("/login");
                }}
              >
                <Icon name="out" />
                Sign out
              </button>
            )}
          </div>
          <p className="note">The download is a JSON file with your classes, assignments, grades and study time.</p>
        </div>
      </div>
    </>
  );
}
