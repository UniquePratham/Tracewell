"use client";

import React from "react";
import { m, type HTMLMotionProps } from "motion/react";

type RevealTag = "div" | "section" | "li" | "article" | "ol" | "ul";

/**
 * Fades and lifts its content into place the first time it scrolls into view.
 * Runs once; with reduced motion the content simply appears.
 */
export function Reveal({
  as = "div",
  delay = 0,
  y = 14,
  children,
  ...rest
}: {
  as?: RevealTag;
  delay?: number;
  y?: number;
  children: React.ReactNode;
} & Omit<HTMLMotionProps<"div">, "children">) {
  const Comp = m[as] as typeof m.div;
  return (
    <Comp
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.3, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </Comp>
  );
}
