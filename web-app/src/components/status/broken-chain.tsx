"use client";

import React from "react";
import { m } from "motion/react";

/**
 * Two chain links pulling apart with an empty test tube between them.
 * Original artwork for TraceWell (not copied from any gallery); it animates
 * once and stays still with reduced motion.
 */
export function BrokenChainArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 120" className={className} role="img" aria-label="A broken custody chain around an empty test tube">
      <m.g initial={{ x: 18 }} animate={{ x: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
        <rect x="14" y="44" width="62" height="32" rx="16" fill="none" stroke="var(--color-ink-2)" strokeWidth="5" />
        <rect x="58" y="50" width="34" height="20" rx="10" fill="none" stroke="var(--color-ink-2)" strokeWidth="5" strokeDasharray="44 14" />
      </m.g>
      <m.g initial={{ x: -18 }} animate={{ x: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
        <rect x="164" y="44" width="62" height="32" rx="16" fill="none" stroke="var(--color-ink-2)" strokeWidth="5" />
        <rect x="148" y="50" width="34" height="20" rx="10" fill="none" stroke="var(--color-ink-2)" strokeWidth="5" strokeDasharray="14 44" />
      </m.g>
      <m.g
        initial={{ rotate: -14, y: -6, opacity: 0 }}
        animate={{ rotate: 8, y: 0, opacity: 1 }}
        transition={{ duration: 0.7, delay: 0.15, type: "spring", bounce: 0.45 }}
        style={{ originX: "120px", originY: "20px" }}
      >
        <path d="M108 14 h24 M112 14 v74 a8 8 0 0 0 16 0 v-74" fill="none" stroke="var(--color-accent)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M114 74 h12" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" opacity="0.5" />
      </m.g>
      <path d="M96 106 h48" stroke="var(--color-rule)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
