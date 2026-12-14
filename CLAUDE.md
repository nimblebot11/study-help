@AGENTS.md

# Study Help: working rules

Next.js 16 (App Router, `cacheComponents: true`) + Supabase. See README.md for setup.

## Next.js
- Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/`. APIs differ from older versions.
- `cacheComponents` prerenders pages, so the current time must only be read on the client: use
  `useNow()` (`src/lib/hooks/use-now.ts`) inside client components rendered under `<Suspense>`.
  Never call `new Date()` / `Date.now()` during server render.
- Client hooks that read request data (`useParams`, `useSearchParams`, `usePathname`) must sit inside a
  `<Suspense>` boundary (see `src/app/app/layout.tsx`, `src/app/login/page.tsx`).

## Data
- Types in `src/lib/types.ts` use snake_case field names that match the database columns exactly. No mapping layer.
- All reads and writes go through the `Store` interface (`src/lib/store/store.ts`). Two implementations
  must stay in sync: `supabase-store.ts` (accounts) and `local-store.ts` (localStorage, used when no
  `NEXT_PUBLIC_SUPABASE_*` vars are set, and in e2e tests).
- Components use `useData()` from `src/lib/data.tsx`. `DataProvider` applies the change optimistically,
  then saves; on failure it shows a toast and reloads from the store. Add new actions there, not ad hoc store calls.
- Adding a table or column needs all of:
  1. a new migration in `supabase/migrations/` (never edit an applied one) with constraints,
     RLS enabled, owner-only policies, and `revoke ... from anon`;
  2. checks in `scripts/test-db.mjs` (other users can't read/write it, cascades work);
  3. the `COLUMNS` whitelist in `supabase-store.ts` (only listed columns are sent);
  4. the type in `types.ts`, and the local store (including cascade deletes that mirror `on delete cascade`).
- Dates: due dates are local `YYYY-MM-DD` keys; use `src/lib/dates.ts`, never `toISOString()` for dates.

## Code
- Pure logic (dates, stats, timer state machine, parsing) lives in `src/lib` with unit tests in `tests/unit/`.
  Keep React out of those files.
- Product name/tagline come from `src/lib/brand.ts`.
- Canvas, AI tools, Stripe and the iOS app are not built yet; don't stub them unless asked.

## Accessibility
- Every input has a visible `<label>`; buttons have accessible names; dialogs use the `Modal` component.
- Tables that stack on phones (`.stack`) keep `role`s and per-cell `data-label`; CSS `::before` labels
  must use empty alt text, e.g. `content: attr(data-label) / "";`, so screen readers don't read them twice.
- E2E tests select by role and label; keep markup compatible with that.

## Secrets
- Never put keys, tokens or passwords in code, commits, tests or chat. Config comes from `.env.local`
  (gitignored); `.env.example` holds names only. Only the Supabase anon key is used client-side.

## Checks
```bash
npm run check                 # typecheck + lint + unit tests
npm run test:e2e              # Playwright, builds and serves on port 3100 in local mode
DATABASE_URL=postgres://postgres@localhost:54329/postgres npm run test:db   # migrations + RLS
```
Run `npm run check` before finishing any change; run `test:db` after touching migrations and
`test:e2e` after UI changes.
