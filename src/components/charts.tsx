"use client";

import { useState } from "react";
import { cn } from "./ui";

/** Validated pair (CVD ΔE ≥ 13): revenue = teal, expenses = clay. */
export const SERIES = { revenue: "#0d9488", expenses: "#c2410c" };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-600">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/**
 * Grouped vertical bars with a shared y-axis and a per-group hover tooltip.
 */
export function GroupedBarChart({
  labels,
  series,
  format,
  formatAxis,
  height = 260,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[] }[];
  format: (n: number) => string;
  formatAxis?: (n: number) => string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const W = 640;
  const H = height;
  const padL = 56;
  const padB = 26;
  const padT = 8;
  const plotW = W - padL - 8;
  const plotH = H - padB - padT;
  const groupW = plotW / Math.max(1, labels.length);
  const gap = 2;
  const barW = Math.min(22, (groupW * 0.62 - gap * (series.length - 1)) / series.length);
  const y = (v: number) => padT + plotH - (v / max) * plotH;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Bar chart">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#e7e5e4" strokeWidth={1} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#78716c" className="tnum">
              {(formatAxis ?? format)(t)}
            </text>
          </g>
        ))}
        {labels.map((label, gi) => {
          const gx = padL + gi * groupW;
          const total = series.length * barW + (series.length - 1) * gap;
          const start = gx + (groupW - total) / 2;
          return (
            <g key={label}>
              {hover === gi && (
                <rect x={gx + 2} y={padT} width={groupW - 4} height={plotH} fill="#f5f5f4" rx={6} />
              )}
              {series.map((s, si) => {
                const v = s.values[gi] ?? 0;
                const h = Math.max(0, (v / max) * plotH);
                const x = start + si * (barW + gap);
                const r = Math.min(4, h / 2, barW / 2);
                // rounded top only, anchored to baseline
                const top = padT + plotH - h;
                const d =
                  h <= 0
                    ? ""
                    : `M${x},${padT + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${padT + plotH} Z`;
                return d ? <path key={s.name} d={d} fill={s.color} /> : null;
              })}
              <text x={gx + groupW / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="#78716c">
                {label}
              </text>
              <rect
                x={gx}
                y={padT}
                width={groupW}
                height={plotH + padB}
                fill="transparent"
                onMouseEnter={() => setHover(gi)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(gi)}
                tabIndex={0}
                aria-label={`${label}: ${series.map((s) => `${s.name} ${format(s.values[gi] ?? 0)}`).join(", ")}`}
              />
            </g>
          );
        })}
        <line x1={padL} x2={W - 8} y1={padT + plotH} y2={padT + plotH} stroke="#a8a29e" />
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-40 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{
            left: `${((padL + (hover + 0.5) * groupW) / W) * 100}%`,
            transform: hover > labels.length / 2 ? "translateX(-105%)" : "translateX(5%)",
          }}
        >
          <p className="mb-1 font-medium text-stone-900">{labels[hover]}</p>
          {series.map((s) => (
            <p key={s.name} className="flex items-center justify-between gap-4 text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm" style={{ background: s.color }} />
                {s.name}
              </span>
              <span className="tnum font-medium text-stone-900">{format(s.values[hover] ?? 0)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** Single-series line for a 0..1 rate (e.g. occupancy), with hover crosshair. */
export function RateLine({
  labels,
  values,
  color = SERIES.revenue,
  height = 180,
  width = 640,
}: {
  labels: string[];
  values: number[];
  color?: string;
  height?: number;
  width?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = width;
  // thin out x labels when crowded
  const every = Math.ceil(labels.length / Math.max(1, Math.floor(width / 64)));
  const H = height;
  const padL = 40;
  const padB = 24;
  const padT = 10;
  const plotW = W - padL - 12;
  const plotH = H - padB - padT;
  const x = (i: number) => padL + (labels.length <= 1 ? plotW / 2 : (i / (labels.length - 1)) * plotW);
  const y = (v: number) => padT + plotH - v * plotH;
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Occupancy line chart">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - 12} y1={y(t)} y2={y(t)} stroke="#e7e5e4" />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#78716c">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        <polygon points={`${x(0)},${y(0)} ${pts} ${x(values.length - 1)},${y(0)}`} fill={color} opacity={0.08} />
        <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + plotH} stroke="#a8a29e" strokeDasharray="3 3" />
        )}
        {values.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3.5} fill="white" stroke={color} strokeWidth={2} />
        ))}
        {labels.map((l, i) =>
          i % every === 0 ? (
            <text key={l + i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fill="#78716c">
              {l}
            </text>
          ) : null,
        )}
        {labels.map((l, i) => (
          <rect
            key={"h" + i}
            x={x(i) - plotW / Math.max(1, labels.length - 1) / 2}
            y={0}
            width={plotW / Math.max(1, labels.length - 1)}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs shadow-lg"
          style={{
            left: `${(x(hover) / W) * 100}%`,
            transform: hover > labels.length / 2 ? "translateX(-110%)" : "translateX(10%)",
          }}
        >
          <span className="text-stone-500">{labels[hover]}</span>{" "}
          <span className="tnum font-medium text-stone-900">{Math.round(values[hover] * 100)}%</span>
        </div>
      )}
    </div>
  );
}

/** Ranked horizontal bars – one hue, sorted, label + value in text ink. */
export function BarList({
  items,
  format,
  color = SERIES.revenue,
  empty = "No data for this period",
}: {
  items: { label: string; value: number; dot?: string; sub?: string }[];
  format: (n: number) => string;
  color?: string;
  empty?: string;
}) {
  const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...sorted.map((i) => i.value));
  const total = sorted.reduce((a, b) => a + b.value, 0);
  if (!sorted.length) return <p className="py-6 text-center text-sm text-stone-500">{empty}</p>;
  return (
    <ul className="space-y-3">
      {sorted.map((i) => (
        <li key={i.label} title={`${i.label}: ${format(i.value)} (${Math.round((i.value / total) * 100)}%)`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-stone-700">
              {i.dot && <span className="size-2.5 shrink-0 rounded-full" style={{ background: i.dot }} />}
              <span className="truncate">{i.label}</span>
              {i.sub && <span className="text-xs text-stone-400">{i.sub}</span>}
            </span>
            <span className="tnum shrink-0 font-medium text-stone-900">
              {format(i.value)}
              <span className="ml-1.5 text-xs font-normal text-stone-400">
                {Math.round((i.value / total) * 100)}%
              </span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-100">
            <div
              className={cn("h-full rounded-full")}
              style={{ width: `${(i.value / max) * 100}%`, background: i.dot ?? color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
