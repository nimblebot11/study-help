# Study Help

A study dashboard for college students: classes, deadlines (assignments and exams), a study timer
(stopwatch and Pomodoro), study-time charts and grades, all in one place.

Built with Next.js 16 (App Router) and Supabase (Postgres, auth, row-level security).

Planned but **not built yet**: Canvas import, AI study tools, subscriptions and an iOS app (see [Roadmap](#roadmap)).

## Quick start (local mode)

With no `NEXT_PUBLIC_SUPABASE_*` variables set, the app runs entirely in the browser: there is no
sign-in, and data is kept in `localStorage` for that browser only. This is useful for development and tests.

```bash
npm install
npm run dev
```

Then open <http://localhost:3000/app>. Node.js 20.9 or later is required.

## Supabase setup (accounts and synced data)

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the schema in `supabase/migrations/`, either by pasting the SQL file into the dashboard's
   SQL editor and running it, or with the Supabase CLI (`supabase link`, then `supabase db push`).
   This creates the `profiles`, `courses`, `assignments` and `study_sessions` tables with row-level
   security so each student can only reach their own rows.
3. Copy `.env.example` to `.env.local` and fill in the values from Project settings, API:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
   ```
4. In Authentication, enable the **Email** provider.
5. In Authentication, URL configuration, set the **Site URL** to where the app runs
   (e.g. `http://localhost:3000` or your production domain) and add **Redirect URLs** for
   `/app` and `/reset-password` on each domain (e.g. `http://localhost:3000/app`,
   `http://localhost:3000/reset-password`).
6. Restart `npm run dev`. Visiting `/app` now asks you to sign in.

Never commit `.env.local` or any Supabase key. Only the public anon key belongs in the app; the
service-role key must never be used in client code.

## Deploy to Vercel

1. Import the repository in Vercel (framework preset: Next.js).
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as environment variables.
3. Deploy, then add the production URL (Site URL and `/app`, `/reset-password` redirect URLs) in Supabase.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm test` | Unit tests (Vitest, `tests/unit`) |
| `npm run test:watch` | Unit tests in watch mode |
| `npm run test:db` | Apply the migrations to a scratch Postgres database and check the RLS rules |
| `npm run test:e2e` | End-to-end tests (Playwright, `tests/e2e`, desktop and phone) in local mode on port 3100 |
| `npm run check` | Typecheck, lint and unit tests |

`test:db` needs a Postgres server where the user can create databases:

```bash
DATABASE_URL=postgres://postgres@localhost:54329/postgres npm run test:db
```

## Project layout

```
src/
  app/                 routes
    page.tsx           landing page
    login/             sign in, sign up, magic link, forgot password
    reset-password/    set a new password from the email link
    app/               the dashboard (behind AppGate): overview, calendar, study timer,
                       classes/[id], settings
  components/          UI (AppGate, Shell, calendar, charts, assignments, forms, modal)
  lib/
    types.ts           row types, snake_case, matching the database
    store/             Store interface + Supabase and localStorage implementations
    data.tsx           DataProvider: loads data, optimistic updates, saves through the Store
    auth.tsx           auth state (Supabase session, or local mode)
    timer.ts           study timer state machine (pure); timer-context.tsx wires it to React
    dates.ts, stats.ts date helpers and study/grade statistics (pure)
    supabase.ts        browser Supabase client
supabase/migrations/   database schema and RLS policies
scripts/test-db.mjs    database / RLS checks
tests/unit/            Vitest unit tests
tests/e2e/             Playwright tests
```

## Roadmap

1. Dashboard: classes, deadlines, study timer, grades, Supabase accounts (done).
2. Canvas import from the Canvas calendar (ICS) feed.
3. AI study tools: flashcards with spaced repetition, quizzes, lecture help and a tutor, with per-user cost limits.
4. Subscriptions with Stripe.
5. iOS App Store release with Capacitor, plus a privacy policy and terms.

## Disclaimer

Study Help is not affiliated with, endorsed by, or sponsored by Instructure or Canvas.
