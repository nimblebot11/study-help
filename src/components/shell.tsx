"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/data";
import { formatClock } from "@/lib/dates";
import { display } from "@/lib/timer";
import { useTimer } from "@/lib/timer-context";
import { CourseForm } from "./course-form";
import { Icon } from "./icon";

function initials(name: string, email: string | null) {
  const src = name.trim() || email?.split("@")[0] || "";
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?").slice(0, 2);
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { auth } = useAuth();
  const { data } = useData();
  const [adding, setAdding] = useState(false);
  const email = auth.status === "signed-in" ? auth.email : null;
  const p = data.profile;
  const here = (href: string, exact = true) => (exact ? path === href : path.startsWith(href)) ? "page" : undefined;

  return (
    <div className="app">
      <a href="#main" className="skip">
        Skip to content
      </a>
      <aside className="side">
        <div className="prof">
          <div className="avatar" aria-hidden>
            {p.display_name.trim() || email ? initials(p.display_name, email) : <svg viewBox="0 0 24 24" width="44" height="44" fill="currentColor"><circle cx="12" cy="8" r="4.2" /><path d="M3.5 21c.8-4.4 4.3-7 8.5-7s7.7 2.6 8.5 7z" /></svg>}
          </div>
          <b>{p.display_name || "Welcome"}</b>
          <small>{p.school || email || "Add your school in Settings"}</small>
          <Link href="/app/settings">Edit profile</Link>
        </div>
        <nav className="nav" aria-label="Main">
          <Link href="/app" aria-current={here("/app")}>
            <Icon name="home" />
            Home
          </Link>
          <Link href="/app/study" aria-current={here("/app/study")}>
            <Icon name="clock" />
            Study time
          </Link>
          <Link href="/app/calendar" aria-current={here("/app/calendar")}>
            <Icon name="cal" />
            Calendar
          </Link>
          <div className="sub">My classes</div>
          {data.courses.map((c) => (
            <Link key={c.id} href={`/app/classes/${c.id}`} aria-current={here(`/app/classes/${c.id}`, false)}>
              <i className="dot" style={{ background: c.color }} />
              {c.code || c.name}
            </Link>
          ))}
          <button type="button" className="muted" onClick={() => setAdding(true)}>
            <Icon name="plus" />
            Add class
          </button>
          <Link href="/app/settings" aria-current={here("/app/settings")}>
            <Icon name="gear" />
            Settings
          </Link>
        </nav>
      </aside>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      {/* Phones and small tablets: a bottom tab bar instead of the sidebar. Classes are on Home. */}
      <nav className="tabbar" aria-label="Main">
        <Link href="/app" aria-current={here("/app") ?? here("/app/classes", false)}>
          <Icon name="home" />
          Home
        </Link>
        <Link href="/app/study" aria-current={here("/app/study")}>
          <Icon name="clock" />
          Study
        </Link>
        <Link href="/app/calendar" aria-current={here("/app/calendar")}>
          <Icon name="cal" />
          Calendar
        </Link>
        <Link href="/app/settings" aria-current={here("/app/settings")}>
          <Icon name="gear" />
          Settings
        </Link>
      </nav>
      {adding && <CourseForm onClose={() => setAdding(false)} />}
    </div>
  );
}

/** Page title row with the always-visible mini timer. */
export function PageHeader({ title, lead, sub, eyebrow, doc }: { title: ReactNode; lead?: ReactNode; sub?: ReactNode; eyebrow?: ReactNode; doc?: string }) {
  const t = useTimer();
  const { data } = useData();
  const c = data.courses.find((x) => x.id === t.state.courseId);
  return (
    <div className="top">
      <title>{`${doc ?? (typeof title === "string" ? title : "Home")} · ${APP_NAME}`}</title>
      <div className="titles">
        {eyebrow}
        <h1>{title}</h1>
        {lead && <span className="lead">{lead}</span>}
        {sub && <span className="sub">{sub}</span>}
      </div>
      <div className={`mini${t.state.running ? " run" : ""}`}>
        <Link href="/app/study" className="c">
          {c ? c.code : "Study timer"}
        </Link>
        <span className="t" aria-live="off">
          {formatClock(display(t.state, t.now))}
        </span>
        {t.state.running ? (
          <button className="icon-btn" onClick={t.pause} aria-label="Pause timer">
            <Icon name="pause" />
          </button>
        ) : (
          <button className="icon-btn" onClick={() => t.start()} aria-label="Start timer">
            <Icon name="play" />
          </button>
        )}
      </div>
    </div>
  );
}
