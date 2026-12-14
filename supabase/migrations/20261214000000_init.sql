-- Study Help: initial schema.
-- Every table is private to its owner through row-level security (RLS).
-- Child rows (assignments, study sessions) may only point at the owner's own classes.

create extension if not exists pgcrypto;

-- ---------- helpers ----------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- profiles ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  school text not null default '' check (char_length(school) <= 120),
  weekly_goal_hours numeric(5, 1) not null default 15 check (weekly_goal_hours between 1 and 100),
  term_start date,
  term_end date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint term_order check (term_start is null or term_end is null or term_end >= term_start)
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- courses ----------

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 40),
  name text not null check (char_length(name) between 1 and 160),
  instructor text not null default '' check (char_length(instructor) <= 120),
  schedule text not null default '' check (char_length(schedule) <= 120),
  color text not null default '#f5a524' check (color ~ '^#[0-9a-fA-F]{6}$'),
  canvas_url text check (canvas_url is null or canvas_url ~ '^https://'),
  canvas_course_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index courses_user_idx on public.courses (user_id);
create trigger courses_updated_at before update on public.courses
  for each row execute function public.set_updated_at();

-- ---------- assignments ----------

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  due_date date,
  points numeric(8, 2) check (points is null or points >= 0),
  score numeric(8, 2) check (score is null or score >= 0),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  source text not null default 'manual' check (source in ('manual', 'canvas')),
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- one copy of each imported Canvas item per user
  constraint assignments_external_unique unique (user_id, source, external_id)
);

create index assignments_user_idx on public.assignments (user_id);
create index assignments_course_idx on public.assignments (course_id);
create trigger assignments_updated_at before update on public.assignments
  for each row execute function public.set_updated_at();

-- ---------- study sessions ----------

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  started_at timestamptz not null,
  minutes integer not null check (minutes between 1 and 1440),
  mode text not null default 'stopwatch' check (mode in ('stopwatch', 'pomodoro', 'manual')),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);

create index study_sessions_user_time_idx on public.study_sessions (user_id, started_at desc);
create index study_sessions_course_idx on public.study_sessions (course_id);

-- ---------- row-level security ----------

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.assignments enable row level security;
alter table public.study_sessions enable row level security;

create policy "own profile: read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "own profile: update" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "own profile: insert" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

create policy "own courses" on public.courses
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Returns true when the class belongs to the signed-in user.
create or replace function public.owns_course(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.courses c where c.id = cid and c.user_id = auth.uid());
$$;

create policy "own assignments" on public.assignments
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_course(course_id));

create policy "own study sessions" on public.study_sessions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.owns_course(course_id));

-- Signed-out visitors get nothing.
revoke all on public.profiles, public.courses, public.assignments, public.study_sessions from anon;
