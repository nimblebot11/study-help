"use client";

import { useEffect, useState, type ReactNode } from "react";

/** A delete button that needs a second press within a few seconds, instead of a browser confirm(). */
export function ConfirmButton({ onConfirm, children, confirmText, className = "btn danger sm", ariaLabel }: { onConfirm: () => void; children: ReactNode; confirmText: string; className?: string; ariaLabel?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" className={`${className}${armed ? " armed" : ""}`} aria-label={armed ? confirmText : ariaLabel} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? confirmText : children}
    </button>
  );
}
