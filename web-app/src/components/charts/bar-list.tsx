"use client";

import React from "react";
import Link from "next/link";
import { m } from "motion/react";

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  href?: string;
}

/**
 * Horizontal bars for one categorical measure (stages, rules, statuses).
 *
 * One series, one hue: the bar length carries the value and the visible number
 * at its end carries it again, so nothing depends on colour or hover. Bars are
 * 10px tall with a 4px rounded data end anchored to a common baseline; rows keep
 * their order (it is the domain order, not a ranking) unless `sort` is set.
 * Growth is animated once on entry and skipped under reduced motion via the
 * app-level MotionConfig.
 */
export function BarList({
  data,
  sort = false,
  hideZero = false,
  valueSuffix = "",
}: {
  data: BarDatum[];
  sort?: boolean;
  hideZero?: boolean;
  valueSuffix?: string;
}) {
  const rows = (hideZero ? data.filter((d) => d.value > 0) : data).slice();
  if (sort) rows.sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...rows.map((d) => d.value));

  return (
    <ul className="space-y-2">
      {rows.map((d, i) => {
        const pct = (d.value / max) * 100;
        const inner = (
          <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_2.5rem] items-center sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_2.5rem] gap-3 text-[11px]">
            <span className="truncate text-[var(--color-ink-2)]" title={d.label}>
              {d.label}
            </span>
            <div className="h-2.5 w-full bg-[var(--color-paper-2)]">
              {d.value > 0 && (
                <m.div
                  className="h-full origin-left rounded-r-[4px] bg-[var(--chart-1)]"
                  style={{ width: `${Math.max(pct, 1.5)}%` }}
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
            </div>
            <span className="text-right font-bold tabular-nums text-[var(--color-ink)]">
              {d.value}
              {valueSuffix}
            </span>
          </div>
        );
        return (
          <li key={d.key}>
            {d.href ? (
              <Link
                href={d.href}
                className="block rounded-sm outline-offset-2 hover:bg-[var(--color-paper-2)]"
              >
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}
