"use client";

import React, { useEffect, useRef, useState } from "react";
import { m, useInView, useReducedMotion } from "motion/react";
import { ClipboardPlus, FlaskConical, Handshake, PackageCheck, ShieldCheck, Stamp } from "lucide-react";

/* The real operator path through the app, in order. Each step names the role
   that performs it and what the server checks before allowing it. */
const STEPS = [
  { icon: ClipboardPlus, role: "Collection officer", title: "Register", body: "A Digital Evidence Twin is created with an opaque QR token and duplicate checks." },
  { icon: Stamp, role: "Collection officer", title: "Collect and seal", body: "Seal evidence is mandatory before the sample can enter SEALED." },
  { icon: Handshake, role: "Transport", title: "Hand over", body: "The courier scans the transfer QR at pickup; custody moves only on acknowledgement." },
  { icon: PackageCheck, role: "Lab reception", title: "Receive", body: "A wrong sample ID or broken seal is refused and recorded as an incident." },
  { icon: FlaskConical, role: "Lab technician", title: "Process and test", body: "Results, reports and aliquots are linked to the parent with SHA-256 digests." },
  { icon: ShieldCheck, role: "Anyone", title: "Verify", body: "The public portal checks the hash chain and the Sethu record, no account needed." },
] as const;

export function HowItWorks() {
  const listRef = useRef<HTMLOListElement>(null);
  const inView = useInView(listRef, { amount: 0.35 });
  const seen = useInView(listRef, { amount: 0.2, once: true });
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState<number | null>(null);

  // While the steps are on screen, the active stage walks 01 → 06 and loops.
  // It pauses while the pointer or keyboard is on a step, and with reduced motion.
  useEffect(() => {
    if (!inView || reduce || held !== null) return;
    const id = setInterval(() => setActive((a) => (a + 1) % STEPS.length), 2400);
    return () => clearInterval(id);
  }, [inView, reduce, held]);
  const current = held ?? active;

  return (
    <section aria-labelledby="how-heading" className="border-b-2 border-[var(--color-ink-rule)]">
      <div className="mx-auto max-w-[1180px] px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="how-heading" className="text-2xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--color-ink)]">
            How it works
          </h2>
          <span className="text-[11px] text-[var(--color-muted)]">Six roles, one custody record</span>
        </div>
        {/* Progress line: draws across as the steps come into view, then marks the active stage. */}
        <div aria-hidden="true" className="relative mt-6 h-[3px] bg-[var(--color-rule)]">
          <m.div
            className="absolute inset-y-0 left-0 w-full origin-left bg-[var(--color-accent)]"
            initial={reduce ? false : { scaleX: 0 }}
            animate={{ scaleX: seen ? (current + 1) / STEPS.length : reduce ? (current + 1) / STEPS.length : 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
          />
        </div>
        <ol ref={listRef} className="grid gap-px border-2 border-t-0 border-[var(--color-ink-rule)] bg-[var(--color-ink-rule)] sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            const on = i === current;
            return (
              <m.li
                key={step.title}
                tabIndex={0}
                onPointerEnter={() => setHeld(i)}
                onPointerLeave={() => setHeld(null)}
                onFocus={() => setHeld(i)}
                onBlur={() => setHeld(null)}
                data-active={on || undefined}
                className="tw-how relative flex flex-col bg-[var(--color-paper-3)] p-5 outline-none"
                initial={reduce ? false : { opacity: 0, y: 18 }}
                animate={seen || reduce ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
                transition={reduce ? { duration: 0 } : { duration: 0.45, delay: i * 0.12, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <div className="flex items-center justify-between">
                  <span className="tw-how-icon relative flex h-9 w-9 items-center justify-center border-2 border-[var(--color-accent)] text-[var(--color-accent)]">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="tw-how-num wayfind-figure text-2xl font-extrabold text-[var(--color-rule)]" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-extrabold text-[var(--color-ink)]">
                  <span className="sr-only">Step {i + 1}: </span>
                  {step.title}
                </h3>
                <div className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--color-accent)]">{step.role}</div>
                <p className="mt-2 text-xs leading-5 text-[var(--color-muted)]">{step.body}</p>
              </m.li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
