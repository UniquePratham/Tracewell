"use client";

/**
 * Copy-to-clipboard button adapted from SmoothUI's ButtonCopy
 * (https://github.com/educlopez/smoothui, MIT licence, (c) Eduardo Calvo).
 * Changes: copies a given value itself, uses the app's LazyMotion `m` components
 * and Laboratory theme tokens, a square 28px target with a 44px hit area, and a
 * polite live region that announces the result.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Check, Copy, LoaderCircle, X } from "lucide-react";

type State = "idle" | "loading" | "success" | "error";

const ICONS: Record<State, React.ReactNode> = {
  idle: <Copy className="h-3.5 w-3.5" aria-hidden="true" />,
  loading: <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />,
  success: <Check className="h-3.5 w-3.5" aria-hidden="true" />,
  error: <X className="h-3.5 w-3.5" aria-hidden="true" />,
};

export function CopyButton({
  value,
  label,
  className = "",
  duration = 1800,
}: {
  /** The text placed on the clipboard. */
  value: string;
  /** What is copied, for the accessible name, e.g. "SHA-256 of CBC test report". */
  label: string;
  className?: string;
  duration?: number;
}) {
  const [state, setState] = useState<State>("idle");
  const reduce = useReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = useCallback(async () => {
    clearTimeout(timer.current);
    setState("loading");
    try {
      await navigator.clipboard.writeText(value);
      setState("success");
    } catch {
      setState("error");
    }
    timer.current = setTimeout(() => setState("idle"), duration);
  }, [value, duration]);

  const message = state === "success" ? "Copied" : state === "error" ? "Copy failed" : "";

  return (
    <>
      <button
        type="button"
        onClick={() => void onClick()}
        aria-label={`Copy ${label}`}
        title={`Copy ${label}`}
        className={`relative inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden border-2 border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink-2)] before:absolute before:-inset-2 before:content-[''] hover:border-[var(--color-ink-rule)] hover:text-[var(--color-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] ${
          state === "success" ? "border-[var(--color-accent)] text-[var(--color-accent)]" : ""
        } ${className}`}
      >
        <AnimatePresence initial={false} mode="popLayout">
          <m.span
            key={state}
            className="flex items-center justify-center"
            initial={reduce ? { opacity: 1 } : { filter: "blur(6px)", opacity: 0, y: -14 }}
            animate={reduce ? { opacity: 1 } : { filter: "blur(0px)", opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { filter: "blur(6px)", opacity: 0, y: 14 }}
            transition={reduce ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.25 }}
          >
            {ICONS[state]}
          </m.span>
        </AnimatePresence>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {message}
      </span>
    </>
  );
}
