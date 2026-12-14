// Applies every migration in supabase/migrations to a scratch Postgres database
// that imitates Supabase's auth setup, then checks the row-level security rules.
//
// Usage: DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run test:db
// (the URL must point at a server where the user can create databases)

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";

const admin = process.env.DATABASE_URL;
if (!admin) {
  console.error("Set DATABASE_URL to a Postgres server you can create databases on.");
  process.exit(2);
}

const dbName = `studyhelp_test_${Date.now()}`;
const root = new pg.Client({ connectionString: admin });
await root.connect();
await root.query(`create database ${dbName}`);

const url = new URL(admin);
url.pathname = `/${dbName}`;
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();

let failures = 0;
const check = (cond, msg) => {
  console.log(`${cond ? "PASS" : "FAIL"} ${msg}`);
  if (!cond) failures++;
};

try {
  // --- imitate the parts of Supabase the migrations rely on ---
  await db.query(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    end $$;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
  `);

  const dir = path.resolve("supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(path.join(dir, f), "utf8"));
    console.log(`applied ${f}`);
  }

  const alice = randomUUID();
  const bob = randomUUID();
  await db.query(`insert into auth.users (id, email) values ($1, 'a@x.test'), ($2, 'b@x.test')`, [alice, bob]);

  // Run a query as a signed-in user (or signed out when uid is null).
  async function as(uid, sql, params = []) {
    await db.query("begin");
    try {
      await db.query(`set local role ${uid ? "authenticated" : "anon"}`);
      await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ""]);
      const r = await db.query(sql, params);
      await db.query("commit");
      return r;
    } catch (e) {
      await db.query("rollback");
      throw e;
    }
  }
  const fails = async (fn) => {
    try {
      await fn();
      return false;
    } catch {
      return true;
    }
  };

  const profiles = await db.query("select id from public.profiles order by id");
  check(profiles.rowCount === 2, "signing up creates a profile row");

  const ac = (await as(alice, `insert into courses (code, name) values ('ACC 222', 'Accounting') returning id, user_id`)).rows[0];
  check(ac.user_id === alice, "new class belongs to the person who made it");
  const bc = (await as(bob, `insert into courses (code, name) values ('BIO 1', 'Bio') returning id`)).rows[0];

  check((await as(alice, "select * from courses")).rowCount === 1, "a student sees only their own classes");
  check((await as(bob, "select * from courses where id = $1", [ac.id])).rowCount === 0, "another student cannot read your class");
  check((await as(bob, "update courses set name = 'hacked' where id = $1", [ac.id])).rowCount === 0, "another student cannot change your class");
  check((await as(bob, "delete from courses where id = $1", [ac.id])).rowCount === 0, "another student cannot delete your class");
  check(await fails(() => as(bob, "insert into courses (user_id, code, name) values ($1, 'X', 'X')", [alice])), "cannot create a class in someone else's account");
  check(await fails(() => as(bob, "update courses set user_id = $1 where id = $2", [alice, bc.id])), "cannot hand a class to someone else");

  check(await fails(() => as(bob, "insert into assignments (course_id, title) values ($1, 'x')", [ac.id])), "cannot add an assignment to someone else's class");
  check(await fails(() => as(bob, "insert into study_sessions (course_id, started_at, minutes) values ($1, now(), 30)", [ac.id])), "cannot log study time to someone else's class");

  await as(alice, "insert into assignments (course_id, title, points) values ($1, 'HW 1', 20)", [ac.id]);
  await as(alice, "insert into study_sessions (course_id, started_at, minutes) values ($1, now(), 45)", [ac.id]);
  check((await as(bob, "select * from assignments")).rowCount === 0, "another student sees none of your assignments");
  check((await as(bob, "select * from study_sessions")).rowCount === 0, "another student sees none of your study time");
  check((await as(bob, "select * from profiles")).rowCount === 1, "a student sees only their own profile");
  check((await as(bob, "update profiles set display_name = 'x' where id = $1", [alice])).rowCount === 0, "cannot edit someone else's profile");

  check(await fails(() => as(alice, "insert into study_sessions (course_id, started_at, minutes) values ($1, now(), 0)", [ac.id])), "study session must be at least a minute");
  check(await fails(() => as(alice, "insert into courses (code, name, color) values ('A', 'B', 'red')")), "class color must be a hex color");
  check(await fails(() => as(alice, "insert into courses (code, name, canvas_url) values ('A', 'B', 'javascript:alert(1)')")), "Canvas link must be https");
  check(await fails(() => as(alice, "insert into assignments (course_id, title, status) values ($1, 'x', 'lost')", [ac.id])), "assignment status is limited to to do, in progress, done");
  check(await fails(() => as(alice, "update profiles set term_start = '2027-05-01', term_end = '2027-01-01' where id = $1", [alice])), "semester cannot end before it starts");

  await as(alice, "insert into assignments (course_id, title, source, external_id) values ($1, 'Q1', 'canvas', 'c-1')", [ac.id]);
  check(await fails(() => as(alice, "insert into assignments (course_id, title, source, external_id) values ($1, 'Q1 again', 'canvas', 'c-1')", [ac.id])), "an imported Canvas item can't be added twice");

  for (const t of ["profiles", "courses", "assignments", "study_sessions"]) {
    check((await as(null, `select count(*)::int as n from ${t}`).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n === 0, `signed-out visitors read nothing from ${t}`);
  }

  await as(alice, "delete from courses where id = $1", [ac.id]);
  const left = await db.query("select (select count(*) from assignments where course_id = $1)::int a, (select count(*) from study_sessions where course_id = $1)::int s", [ac.id]);
  check(left.rows[0].a === 0 && left.rows[0].s === 0, "deleting a class deletes its assignments and study time");

  await db.query("delete from auth.users where id = $1", [bob]);
  check((await db.query("select count(*)::int n from courses where user_id = $1", [bob])).rows[0].n === 0, "deleting an account deletes all its data");
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await db.end();
  await root.query(`drop database ${dbName}`);
  await root.end();
}

console.log(failures ? `\n${failures} database check(s) failed` : "\nAll database checks passed");
process.exit(failures ? 1 : 0);
