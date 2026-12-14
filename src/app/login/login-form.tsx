"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { APP_NAME } from "@/lib/brand";
import { supabase, supabaseConfigured } from "@/lib/supabase";

type Mode = "signin" | "signup" | "link" | "forgot";

/** Only allow redirects back into the app, never to another site. */
function safeNext(v: string | null): string {
  return v && v.startsWith("/app") && !v.startsWith("//") ? v : "/app";
}

function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match. Try again, or reset your password.";
  if (/email not confirmed/i.test(message)) return "Confirm your email first: open the link we sent you.";
  if (/already registered/i.test(message)) return "There's already an account with this email. Sign in instead.";
  if (/password should be at least/i.test(message)) return "Use a password of at least 8 characters.";
  if (/rate limit|too many/i.test(message)) return "Too many tries. Wait a minute and try again.";
  return message;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { auth } = useAuth();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  useEffect(() => {
    if (auth.status === "signed-in") router.replace(next);
  }, [auth.status, next, router]);

  if (!supabaseConfigured)
    return (
      <div className="card auth">
        <h1>{APP_NAME}</h1>
        <p className="note" style={{ margin: "10px 0 18px" }}>
          Accounts aren&apos;t set up on this copy of the app, so it runs in local mode and saves to this browser.
        </p>
        <Link className="btn" href="/app">
          Open the app
        </Link>
      </div>
    );

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    const sb = supabase();
    const redirect = `${window.location.origin}${next}`;
    setBusy(true);
    setError("");
    try {
      if (mode === "signin") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "signup") {
        if (password.length < 8) throw new Error("Password should be at least 8 characters");
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (!data.session) setSent(`We sent a confirmation link to ${email}. Open it to finish signing up.`);
      } else if (mode === "link") {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
        if (error) throw error;
        setSent(`We sent a sign-in link to ${email}. Open it on this device.`);
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setSent(`If there's an account for ${email}, a reset link is on its way.`);
      }
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : "Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  const title = { signin: "Welcome back", signup: "Create your account", link: "Sign in with a link", forgot: "Reset your password" }[mode];

  return (
    <div className="card auth">
      <Link href="/" className="brand" style={{ marginBottom: 18 }}>
        <span className="brand-mark">S</span>
        {APP_NAME}
      </Link>
      <h1>{title}</h1>
      {(mode === "signin" || mode === "signup") && (
        <div className="switch" role="group" aria-label="Sign in or sign up">
          <button type="button" aria-pressed={mode === "signin"} onClick={() => (setMode("signin"), setError(""), setSent(""))}>
            Sign in
          </button>
          <button type="button" aria-pressed={mode === "signup"} onClick={() => (setMode("signup"), setError(""), setSent(""))}>
            Create account
          </button>
        </div>
      )}
      {sent ? (
        <div className="form" style={{ marginTop: 16 }}>
          <p>{sent}</p>
          <button className="link" onClick={() => (setSent(""), setMode("signin"))}>
            Back to sign in
          </button>
        </div>
      ) : (
        <form className="form" onSubmit={submit} style={{ marginTop: mode === "signin" || mode === "signup" ? 0 : 16 }}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          {(mode === "signin" || mode === "signup") && (
            <label>
              Password
              <input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 8 : undefined} required />
            </label>
          )}
          {error && (
            <p className="err" role="alert">
              {error}
            </p>
          )}
          <button className="btn" disabled={busy}>
            {busy ? "Please wait…" : { signin: "Sign in", signup: "Create account", link: "Email me a link", forgot: "Send reset link" }[mode]}
          </button>
          <div className="acts" style={{ justifyContent: "space-between" }}>
            {mode === "signin" ? (
              <>
                <button type="button" className="link" onClick={() => setMode("link")}>
                  Email me a sign-in link
                </button>
                <button type="button" className="link" onClick={() => setMode("forgot")}>
                  Forgot password?
                </button>
              </>
            ) : mode !== "signup" ? (
              <button type="button" className="link" onClick={() => setMode("signin")}>
                Back to sign in
              </button>
            ) : (
              <span className="note">Use at least 8 characters for your password.</span>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
