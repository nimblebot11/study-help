"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase, supabaseConfigured } from "@/lib/supabase";

/** Landing page for the password-reset email link: the link signs the student in, then they choose a new password. */
export default function ResetPasswordPage() {
  const { auth } = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="auth-wrap">
      <div className="card auth">
        <h1>Choose a new password</h1>
        {!supabaseConfigured || auth.status === "signed-out" ? (
          <p className="note" style={{ marginTop: 12 }}>
            This reset link has expired or was already used. Request a new one from the sign-in page.
          </p>
        ) : (
          <form
            className="form"
            style={{ marginTop: 16 }}
            onSubmit={async (e) => {
              e.preventDefault();
              const password = String(new FormData(e.currentTarget).get("password") ?? "");
              if (password.length < 8) return setError("Use at least 8 characters.");
              setBusy(true);
              const { error } = await supabase().auth.updateUser({ password });
              setBusy(false);
              if (error) return setError(error.message);
              router.replace("/app");
            }}
          >
            <label>
              New password
              <input name="password" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            {error && <p className="err">{error}</p>}
            <button className="btn" disabled={busy || auth.status === "loading"}>
              Save password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
