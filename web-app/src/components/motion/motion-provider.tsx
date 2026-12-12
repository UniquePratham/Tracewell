"use client";

import React from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";

/**
 * App-wide Motion setup. domAnimation (the smaller feature set) is bundled so
 * entrances never wait on a network round trip; components that need layout
 * animation load domMax themselves (see ./features). Every animation honours
 * the operating system's reduced-motion setting.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
