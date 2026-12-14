import { Suspense, type ReactNode } from "react";
import { AppGate } from "@/components/app-gate";

export default function AppLayout({ children }: { children: ReactNode }) {
  // The whole app is private and per-request, so it streams in behind a loading screen.
  return (
    <Suspense fallback={<div className="loading">Loading…</div>}>
      <AppGate>{children}</AppGate>
    </Suspense>
  );
}
