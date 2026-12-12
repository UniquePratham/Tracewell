"use client";

import React from "react";
import { STAGE_ICON } from "./icons";

export interface StageStep {
  key: string;
  label: string;
  /** Optional short state shown under the label, e.g. a timestamp. */
  meta?: string;
}

/**
 * Horizontal custody progress rail.
 *
 * Completed steps are filled, the current step is accented and marked with
 * `aria-current="step"`, and future steps are outlined. The whole rail is an
 * ordered list so a screen reader announces position and total.
 */
export function StageRail({
  steps,
  currentIndex,
  className = "",
}: {
  steps: StageStep[];
  currentIndex: number;
  className?: string;
}) {
  const total = steps.length;
  const clamped = Math.max(0, Math.min(currentIndex, total - 1));
  const pct = total > 1 ? (clamped / (total - 1)) * 100 : 0;

  return (
    <div className={className}>
      <div className="relative">
        {/* Track */}
        <div
          aria-hidden="true"
          className="absolute left-0 right-0 top-[7px] h-0.5 bg-[var(--color-rule)]"
        />
        {/* Filled portion */}
        <div
          aria-hidden="true"
          className="absolute left-0 top-[7px] h-0.5 bg-[var(--color-accent)] transition-[width] duration-500 ease-out"
          style={{ width: `${pct}%` }}
        />
        <ol className="relative flex justify-between gap-1">
          {steps.map((step, i) => {
            const done = i < clamped;
            const current = i === clamped;
            const Icon = STAGE_ICON[step.key];
            return (
              <li
                key={step.key}
                aria-current={current ? "step" : undefined}
                className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
              >
                <span
                  aria-hidden="true"
                  className={[
                    "flex h-5 w-5 shrink-0 items-center justify-center border-2",
                    done
                      ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)]"
                      : current
                        ? "border-[var(--color-accent)] bg-[var(--color-paper-3)] text-[var(--color-accent)] ring-2 ring-[var(--color-accent)] ring-offset-1 ring-offset-[var(--color-paper-3)]"
                        : "border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-muted)]",
                  ].join(" ")}
                >
                  {Icon ? (
                    <Icon className="h-3 w-3" />
                  ) : (
                    <span className="block h-1.5 w-1.5 bg-current" />
                  )}
                </span>
                <span
                  className={[
                    "hidden text-center text-[10px] leading-tight sm:block",
                    current
                      ? "font-extrabold text-[var(--color-ink)]"
                      : done
                        ? "font-medium text-[var(--color-ink-2)]"
                        : "text-[var(--color-muted)]",
                  ].join(" ")}
                >
                  {step.label}
                </span>
                {step.meta && (
                  <span className="hidden text-[9px] text-[var(--color-muted)] sm:block">
                    {step.meta}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mt-2 text-[11px] text-[var(--color-muted)] sm:hidden">
        Step {clamped + 1} of {total}: {steps[clamped]?.label}
      </p>
    </div>
  );
}
