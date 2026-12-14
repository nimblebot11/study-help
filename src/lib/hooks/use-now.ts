"use client";

import { useEffect, useState } from "react";

/** Current time, refreshed every `everyMs` (default one minute) so dates roll over at midnight. */
export function useNow(everyMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
