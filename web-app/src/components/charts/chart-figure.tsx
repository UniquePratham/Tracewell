"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Table2, BarChart3 } from "lucide-react";

/** Width of an element, kept current with a ResizeObserver. */
export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => {
      setWidth(Math.round(entry.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export interface ChartTable {
  columns: string[];
  rows: Array<Array<string | number>>;
}

/**
 * The frame every chart sits in: a title, a plain-language summary that screen
 * readers announce with the figure, and a "Table" toggle that swaps the plot for
 * the exact numbers. The table is the accessible fallback for colour, hover and
 * small marks, so it is never optional.
 */
export function ChartFigure({
  title,
  subtitle,
  summary,
  table,
  badge,
  empty,
  emptyText = "No data recorded yet.",
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  summary: string;
  table: ChartTable;
  badge?: React.ReactNode;
  empty?: boolean;
  emptyText?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  const summaryId = useId();

  return (
    <figure
      aria-describedby={summaryId}
      className={`flex min-w-0 flex-col border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] ${className}`}
    >
      <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--color-ink-rule)] px-4 py-3">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-[var(--color-ink)]">
            {title}
            {badge}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">{subtitle}</p>
          )}
        </div>
        {!empty && (
          <button
            type="button"
            aria-pressed={showTable}
            onClick={() => setShowTable((v) => !v)}
            className="wayfind-btn inline-flex shrink-0 items-center gap-1.5 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2 py-1 text-[11px] font-bold text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
          >
            {showTable ? (
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {showTable ? "Chart" : "Table"}
            <span className="sr-only"> view of {title}</span>
          </button>
        )}
      </div>
      <figcaption id={summaryId} className="sr-only">
        {summary}
      </figcaption>
      <div className="min-w-0 flex-1 p-4">
        {empty ? (
          <p className="py-6 text-center text-xs text-[var(--color-muted)]">{emptyText}</p>
        ) : showTable ? (
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[var(--color-paper-2)] text-[11px] text-[var(--color-muted)]">
                <tr>
                  {table.columns.map((c, i) => (
                    <th
                      key={c}
                      scope="col"
                      className={`px-2 py-1.5 font-medium ${i > 0 ? "text-right" : ""}`}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-rule)]">
                {table.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`px-2 py-1.5 ${ci > 0 ? "text-right tabular-nums text-[var(--color-ink)]" : "text-[var(--color-ink-2)]"}`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div aria-hidden="true">{children}</div>
        )}
      </div>
    </figure>
  );
}

export function humanize(key: string) {
  const s = key.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
