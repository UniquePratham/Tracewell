import React from "react";
import { LIFECYCLE_STAGES } from "@/lib/custody/lifecycle";

export function CustodyStepper({ currentStage }: { currentStage: string }) {
  const currentIdx = LIFECYCLE_STAGES.indexOf(currentStage as never);

  return (
    <div
      className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-11"
      role="list"
      aria-label="11-stage chain of custody sequence"
    >
      {LIFECYCLE_STAGES.map((stage, idx) => {
        const isDone = currentIdx > idx;
        const isCurrent = currentIdx === idx;
        return (
          <div
            key={stage}
            role="listitem"
            aria-current={isCurrent ? "step" : undefined}
            className="border-2 px-2 py-2 text-[10px] leading-tight"
            style={{
              borderColor: isCurrent
                ? "var(--color-accent)"
                : isDone
                  ? "var(--color-ink-rule)"
                  : "var(--color-rule)",
              backgroundColor: isCurrent
                ? "var(--color-accent)"
                : isDone
                  ? "var(--color-ink)"
                  : "var(--color-paper-3)",
              color: isCurrent
                ? "var(--color-accent-ink)"
                : isDone
                  ? "var(--color-paper)"
                  : "var(--color-muted)",
            }}
          >
            <div className="font-bold tabular-nums">
              {String(idx + 1).padStart(2, "0")}
            </div>
            <div className="mt-1 truncate font-medium">{stage}</div>
          </div>
        );
      })}
    </div>
  );
}
