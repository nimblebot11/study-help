import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="auth-wrap">
      <Suspense fallback={<div className="card auth loading">Loading…</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
