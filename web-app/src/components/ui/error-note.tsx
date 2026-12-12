"use client";

/** A plain-language error with the technical detail tucked behind a "Details" toggle. */
import React from "react";

export type ErrorInfo = { text: string; detail?: string };

export function ErrorNote({ error, className = "" }: { error: ErrorInfo; className?: string }) {
  return (
    <div
      role="alert"
      style={{
        backgroundColor: "var(--tone-danger-bg)",
        borderColor: "var(--tone-danger-border)",
        color: "var(--tone-danger-fg)",
      }}
      className={`border-2 p-3 text-xs ${className}`}
    >
      <p>{error.text}</p>
      {error.detail && error.detail !== error.text && (
        <details className="mt-1.5">
          <summary className="cursor-pointer select-none text-[11px] font-bold underline-offset-2 hover:underline">
            Details
          </summary>
          <p className="mt-1 break-words font-mono text-[11px] opacity-80">{error.detail}</p>
        </details>
      )}
    </div>
  );
}
