"use client";

import React from "react";

export interface SparkPoint {
  label: string;
  value: number;
}

/**
 * A compact trend line for a metric card.
 *
 * Drawn as an inline SVG polyline so it needs no chart library and inherits the
 * accent token. The series is exposed to assistive tech as a text summary
 * rather than as an unlabelled graphic.
 */
export function Sparkline({
  points,
  width = 120,
  height = 32,
  className = "",
}: {
  points: SparkPoint[];
  width?: number;
  height?: number;
  className?: string;
}) {
  if (points.length < 2) {
    return (
      <span className={`text-[10px] text-[var(--color-muted)] ${className}`}>
        Not enough data
      </span>
    );
  }

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 2;

  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * (width - pad * 2) + pad;
    const y = height - pad - ((p.value - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });

  const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${pad},${height - pad} ${line} ${width - pad},${height - pad}`;
  const last = coords[coords.length - 1];
  const summary = `${points.length} readings, from ${values[0]} to ${values[values.length - 1]}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={summary}
      className={className}
    >
      <polygon points={area} fill="var(--color-accent)" opacity="0.12" />
      <polyline
        points={line}
        fill="none"
        stroke="var(--color-accent)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={last[0]} cy={last[1]} r="2" fill="var(--color-accent)" />
    </svg>
  );
}
