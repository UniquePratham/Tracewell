"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Counts a number up when it first scrolls into view.
 *
 * The value is rendered as text, so it is readable with scripting off and by a
 * screen reader at its final value. Motion is skipped entirely under
 * `prefers-reduced-motion`, and the animation is a single rAF loop that stops
 * when it finishes — no interval left running behind a hidden tab.
 */
export function AnimatedNumber({
  value,
  durationMs = 900,
  className = "",
  format = (n: number) => String(Math.round(n)),
}: {
  value: number;
  durationMs?: number;
  className?: string;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [display, setDisplay] = useState(value);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced || value === 0) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    let start = 0;

    const run = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / durationMs);
      // easeOutCubic: fast start, settles without overshoot
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(value * eased);
      if (t < 1) frame = requestAnimationFrame(run);
      else setDisplay(value);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !started.current) {
          started.current = true;
          frame = requestAnimationFrame(run);
          observer.disconnect();
        }
      },
      { threshold: 0.4 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [value, durationMs]);

  return (
    <span ref={ref} className={className} aria-label={format(value)}>
      {format(display)}
    </span>
  );
}
