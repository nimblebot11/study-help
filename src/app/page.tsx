import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";

const FEATURES: { icon: IconName; title: string; body: string }[] = [
  { icon: "home", title: "Every class on one screen", body: "Each class gets its own page with deadlines, grades and study hours, and the home screen shows the whole week at a glance." },
  { icon: "clock", title: "Study time that adds up", body: "A stopwatch or Pomodoro timer for each class, a weekly goal and a streak, so you can see where your hours actually go." },
  { icon: "cal", title: "Never miss a deadline", body: "Assignments and exams on one calendar, with what's due this week and anything overdue flagged on the home screen." },
  { icon: "star", title: "Know your grade", body: "Type scores as you get them back, like 18/20 or 90%, and each class keeps a running grade weighted by points." },
];

function PreviewBars() {
  const a = [40, 75, 30, 90, 55, 20, 65];
  const b = [60, 35, 70, 45, 80, 30, 50];
  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="ch" style={{ marginBottom: 0 }}>
        <b style={{ fontWeight: 500 }}>Hours by day</b>
      </div>
      <div className="bars" style={{ height: 150, minHeight: 150, marginTop: 10 }} aria-hidden>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => (
          <div className="bcol" key={d}>
            <div className="bpair">
              <i className="b2" style={{ height: `${b[i]}%` }} />
              <i style={{ height: `${a[i]}%` }} />
            </div>
            <span>{d}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <>
      <header className="pub-nav">
        <Link href="/" className="brand">
          <span className="brand-mark">S</span>
          {APP_NAME}
        </Link>
        <div className="acts">
          <Link href="/login" className="btn ghost sm nav-signin" style={{ color: "#fff", borderColor: "rgba(255,255,255,.35)" }}>
            Sign in
          </Link>
          <Link href="/login?mode=signup" className="btn sm">
            Get started
          </Link>
        </div>
      </header>
      <main>
      <section className="hero">
        <div className="hero-in">
          <div style={{ paddingBottom: 48 }}>
            <h1>Your whole semester, organized.</h1>
            <p>{APP_TAGLINE}</p>
            <div className="acts">
              <Link href="/login?mode=signup" className="btn">
                Create a free account
              </Link>
              <Link href="/login" className="btn ghost" style={{ color: "#fff", borderColor: "rgba(255,255,255,.35)" }}>
                Sign in
              </Link>
            </div>
          </div>
          <div className="shot" role="img" aria-label="Preview of the dashboard: hours studied, work due and study streak, with a chart of hours by day">
            <div className="grid shot-kpis">
              <div className="card kpi dark" style={{ minHeight: 96 }}>
                <div className="h">Studied this week</div>
                <div className="v">
                  12.5<small>hours</small>
                </div>
              </div>
              <div className="card kpi" style={{ minHeight: 96 }}>
                <div className="h">Due this week</div>
                <div className="v">4</div>
              </div>
              <div className="card kpi" style={{ minHeight: 96 }}>
                <div className="h">Streak</div>
                <div className="v">
                  6<small>days</small>
                </div>
              </div>
            </div>
            <PreviewBars />
          </div>
        </div>
      </section>
      <section className="features" aria-labelledby="features-h">
        <h2 id="features-h" className="sr-only">
          What it does
        </h2>
        {FEATURES.map((f) => (
          <div key={f.title} className="card">
            <div className="feat-ic">
              <Icon name={f.icon} />
            </div>
            <h3>{f.title}</h3>
            <p>{f.body}</p>
          </div>
        ))}
      </section>
      </main>
      <footer className="footer">
        © {APP_NAME}. Not affiliated with Instructure or Canvas.
      </footer>
    </>
  );
}
