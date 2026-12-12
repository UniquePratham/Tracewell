"use client";

import React from "react";
import { m } from "motion/react";

/** Staggered entrance for the hero copy; runs once on load. */
export function HeroIntro({ children }: { children: React.ReactNode }) {
  return (
    <m.div
      className="min-w-0"
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
    >
      {children}
    </m.div>
  );
}

export function HeroItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <m.div
      className={className}
      variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] } } }}
    >
      {children}
    </m.div>
  );
}
