"use client";

import React, { useMemo, useState } from "react";
import { useElementWidth } from "./chart-figure";

export interface LineSeries {
  key: string;
  label: string;
  /** CSS colour, normally a chart token such as var(--chart-1). */
  color: string;
  values: Array<number | null>;
}

/**
 * A small multi-series line chart drawn in SVG against design tokens.
 *
 * One y-axis only. 2px lines, round joins, 8px markers on the hovered point.
 * A crosshair and tooltip follow the pointer; arrow keys move it when the plot
 * has focus, so the same reading is available from the keyboard. An optional
 * horizontal band marks a safe range (for example, a storage temperature
 * window). The parent ChartFigure supplies the text summary and table view.
 */
export function LineChart({
  labels,
  series,
  height = 180,
  band,
  yUnit = "",
  formatY = (n: number) => String(Math.round(n * 10) / 10),
  ariaLabel,
  integer = false,
}: {
  labels: string[];
  series: LineSeries[];
  height?: number;
  band?: { min: number; max: number; label: string };
  yUnit?: string;
  formatY?: (n: number) => string;
  ariaLabel: string;
  /** Counts: keep gridlines on whole numbers. */
  integer?: boolean;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const pad = { top: 10, right: 12, bottom: 22, left: 34 };
  const w = Math.max(width, 200);
  const innerW = w - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const n = labels.length;

  const { yMin, yMax, ticks } = useMemo(() => {
    const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
    if (band) all.push(band.min, band.max);
    let lo = Math.min(0, ...all);
    let hi = Math.max(1, ...all);
    if (band || lo < 0) {
      lo = Math.min(...all);
      hi = Math.max(...all);
      const padY = (hi - lo || 1) * 0.15;
      lo -= padY;
      hi += padY;
    }
    const raw = niceStep((hi - lo) / 3);
    const step = integer ? Math.max(1, Math.ceil(raw)) : raw;
    const start = Math.floor(lo / step) * step;
    const end = Math.ceil(hi / step) * step;
    const t: number[] = [];
    for (let v = start; v <= end + step / 2; v += step) t.push(Math.round(v * 1000) / 1000);
    return { yMin: start, yMax: end, ticks: t };
  }, [series, band, integer]);

  const x = (i: number) => pad.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => pad.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH;

  const path = (vals: Array<number | null>) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - pad.left;
    const i = n <= 1 ? 0 : Math.round((px / innerW) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };
  const onKey = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      setHover((h) => {
        const cur = h ?? (e.key === "ArrowRight" ? -1 : n);
        return Math.min(n - 1, Math.max(0, cur + (e.key === "ArrowRight" ? 1 : -1)));
      });
    } else if (e.key === "Escape") setHover(null);
  };

  // Evenly spaced x labels counted back from the latest point, which is always shown.
  const longest = Math.max(1, ...labels.map((l) => l.length));
  const slot = longest * 6.2 + 14; // 10px mono glyphs are about 6px wide
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(innerW / slot))));
  const tipLeft = hover != null ? Math.min(Math.max(x(hover), 70), w - 70) : 0;

  return (
    <div ref={ref} className="relative w-full select-none">
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--color-ink-2)]">
          {series.map((s, si) => (
            <li key={s.key} className="inline-flex items-center gap-1.5">
              <svg width="18" height="8" aria-hidden="true">
                <line
                  x1="1"
                  x2="17"
                  y1="4"
                  y2="4"
                  stroke={s.color}
                  strokeWidth="2"
                  strokeDasharray={si === 1 ? "4 3" : undefined}
                  strokeLinecap="round"
                />
              </svg>
              {s.label}
            </li>
          ))}
        </ul>
      )}
      {width > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          className="block overflow-visible outline-offset-2"
        >
          {band && (
            <g>
              <rect
                x={pad.left}
                width={innerW}
                y={y(band.max)}
                height={Math.max(0, y(band.min) - y(band.max))}
                fill="var(--chart-band)"
              />
              <text
                x={pad.left + innerW - 4}
                y={y(band.max) + 11}
                textAnchor="end"
                className="fill-[var(--color-muted)] text-[10px]"
              >
                {band.label}
              </text>
            </g>
          )}
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={pad.left}
                x2={pad.left + innerW}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--color-rule)"
                strokeWidth="1"
              />
              <text
                x={pad.left - 6}
                y={y(t) + 3}
                textAnchor="end"
                className="fill-[var(--color-muted)] text-[10px] tabular-nums"
              >
                {formatY(t)}
              </text>
            </g>
          ))}
          {labels.map((l, i) =>
            (n - 1 - i) % every === 0 ? (
              <text
                key={i}
                x={x(i)}
                y={height - 6}
                textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
                className="fill-[var(--color-muted)] text-[10px]"
              >
                {l}
              </text>
            ) : null
          )}
          {hover != null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={pad.top}
              y2={pad.top + innerH}
              stroke="var(--color-ink-rule)"
              strokeWidth="1"
            />
          )}
          {series.map((s, si) => (
            <path
              key={s.key}
              d={path(s.values)}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={si === 1 ? "5 4" : undefined}
            />
          ))}
          {series.map((s) =>
            s.values.length === 1 && s.values[0] != null ? (
              <circle key={s.key} cx={x(0)} cy={y(s.values[0])} r="4" fill={s.color} />
            ) : null
          )}
          {hover != null &&
            series.map((s) =>
              s.values[hover] != null ? (
                <circle
                  key={s.key}
                  cx={x(hover)}
                  cy={y(s.values[hover] as number)}
                  r="4.5"
                  fill={s.color}
                  stroke="var(--color-paper-3)"
                  strokeWidth="2"
                />
              ) : null
            )}
        </svg>
      )}
      {hover != null && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2 py-1.5 text-[11px] shadow-sm"
          style={{ left: tipLeft }}
        >
          <div className="font-bold text-[var(--color-ink)]">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5 text-[var(--color-ink-2)]">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}:{" "}
              <span className="font-bold tabular-nums text-[var(--color-ink)]">
                {s.values[hover] == null ? "—" : `${formatY(s.values[hover] as number)}${yUnit}`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function niceStep(raw: number) {
  if (!isFinite(raw) || raw <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return Math.max(nice * p, 0.1);
}
