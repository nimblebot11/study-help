"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, supabaseConfigured } from "./supabase";
import { LOCAL_USER_ID } from "./store/local-store";

export type AuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "signed-in"; userId: string; email: string | null; local: boolean };

const AuthContext = createContext<{ auth: AuthState; signOut: () => Promise<void> }>({ auth: { status: "loading" }, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>(() =>
    supabaseConfigured ? { status: "loading" } : { status: "signed-in", userId: LOCAL_USER_ID, email: null, local: true },
  );

  useEffect(() => {
    if (!supabaseConfigured) return;
    const sb = supabase();
    let alive = true;
    sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const u = data.session?.user;
      setAuth(u ? { status: "signed-in", userId: u.id, email: u.email ?? null, local: false } : { status: "signed-out" });
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setAuth((prev) => {
        if (!u) return { status: "signed-out" };
        if (prev.status === "signed-in" && prev.userId === u.id && prev.email === (u.email ?? null)) return prev;
        return { status: "signed-in", userId: u.id, email: u.email ?? null, local: false };
      });
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    if (supabaseConfigured) await supabase().auth.signOut();
  };

  return <AuthContext.Provider value={{ auth, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
