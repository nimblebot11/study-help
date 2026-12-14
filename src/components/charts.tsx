"use client";

import { useEffect, useRef, useState } from "react";
import { MONTHS, WEEKDAYS } from "@/lib/dates";
import { formatHours } from "@/lib/stats";

/** Paired daily bars: this week (accent) beside last week (navy), like the dashboard reference. */
export function WeekBars({ thisWeek, lastWeek }: { thisWeek: number[]; lastWeek: number[] }) {
  const max = Math.max(1, ...thisWeek, ...lastWeek);
  const top = thisWeek.indexOf(Math.max(...thisWeek));
  return (
    <div className="bars" role="img" aria-label={`Hours by day. This week: ${thisWeek.map((h, i) => `${WEEKDAYS[i]} ${formatHours(h)}`).join(", ")}.`}>
      {WEEKDAYS.map((d, i) => (
        <div className="bcol" key={d}>
          <div className="bpair">
            <i className={lastWeek[i] > 0 ? "b2" : "b2 zero"} style={{ height: `${(lastWeek[i] / max) * 100}%` }} title={`Last week: ${formatHours(lastWeek[i])} h`} />
            <i className={thisWeek[i] > 0 ? undefined : "zero"} style={{ height: `${(thisWeek[i] / max) * 100}%` }} title={`This week: ${formatHours(thisWeek[i])} h`}>
              {i === top && thisWeek[i] > 0 && <b className="tag">{formatHours(thisWeek[i])} h</b>}
            </i>
          </div>
          <span>{d}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ percent }: { percent: number }) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="donut" style={{ ["--p" as string]: p }} role="img" aria-label={`${p}% of weekly goal`}>
      <span>{p}%</span>
    </div>
  );
}

function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 600, h: 200 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.max(200, e.contentRect.width), h: Math.max(160, e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Smooth areas of weekly hours per class over recent weeks. */
export function WeeklyAreas({ series, weekStarts }: { series: { id: string; color: string; label: string; values: number[] }[]; weekStarts: Date[] }) {
  const [ref, { w, h }] = useWidth<SVGSVGElement>();
  const base = h - 22;
  const n = weekStarts.length;
  const peak = Math.max(0, ...series.flatMap((s) => s.values));
  const max = Math.max(1, peak);
  const x = (i: number) => 10 + (i * (w - 20)) / Math.max(1, n - 1);
  const y = (v: number) => base - (v / max) * (base - 16);
  // Room for about one "Dec 14" label per 60px; count back from the latest week so it always shows.
  const step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((w - 20) / 60))));
  return (
    <svg ref={ref} className="area" role="img" aria-label="Weekly study hours by class over recent weeks" preserveAspectRatio="none">
      <line x1={0} x2={w} y1={base} y2={base} stroke="var(--line)" />
      {series.map((s) => {
        const pts = s.values.map((v, i) => [x(i), y(v)] as const);
        let d = `M${pts[0][0]},${pts[0][1]}`;
        for (let i = 1; i < pts.length; i++) {
          const [x0, y0] = pts[i - 1];
          const [x1, y1] = pts[i];
          const m = (x0 + x1) / 2;
          d += ` C${m},${y0} ${m},${y1} ${x1},${y1}`;
        }
        return (
          <g key={s.id}>
            <path d={`${d} L${x(n - 1)},${base} L${x(0)},${base}Z`} fill={s.color} fillOpacity={0.3} />
            <path d={d} fill="none" stroke={s.color} strokeWidth={2} />
          </g>
        );
      })}
      {weekStarts.map((d, i) =>
        (n - 1 - i) % step === 0 ? (
          <text key={i} x={x(i)} y={h - 5} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>
            {MONTHS[d.getMonth()]} {d.getDate()}
          </text>
        ) : null,
      )}
      {peak > 0 ? (
        <text x={w - 2} y={12} textAnchor="end">
          peak {formatHours(peak)} h
        </text>
      ) : (
        <text x={w / 2} y={base / 2} textAnchor="middle">
          Study hours will show here week by week
        </text>
      )}
    </svg>
  );
}

/** Horizontal bar row: label, bar, value. */
export function HBar({ label, value, max, color, suffix = " h" }: { label: string; value: number; max: number; color: string; suffix?: string }) {
  return (
    <div className="hbar">
      <span>{label}</span>
      <span className="tr">
        <i style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color }} />
      </span>
      <span className="n">
        {formatHours(value)}
        {suffix}
      </span>
    </div>
  );
}
