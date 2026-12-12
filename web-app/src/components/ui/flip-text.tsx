"use client";

/**
 * Per-letter 3D flip, adapted from ObsidianUI's FlipText
 * (https://github.com/Atharvsinh-codez/ObsidianUI, MIT licence).
 * Changes: plays once by default, the real text is given to screen readers once
 * (the letters are aria-hidden), and the animation is off under reduced motion
 * (see .flip-char in globals.css).
 */
import React, { useMemo } from "react";

export function FlipText({
  children,
  className = "",
  duration = 2.2,
  delay = 0,
  loop = false,
}: {
  children: string;
  className?: string;
  duration?: number;
  delay?: number;
  loop?: boolean;
}) {
  const words = useMemo(() => children.split(" "), [children]);
  const total = children.length;
  let index = 0;

  return (
    <span className={`inline-block leading-none ${className}`}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true" className="inline-block" style={{ perspective: "1000px" }}>
        {words.map((word, w) => {
          const chars = word.split("").map((char, c) => {
            const at = index++;
            const wave = Math.sin((at / total) * (Math.PI / 2)) * (duration * 0.25) + delay;
            return (
              <span
                key={c}
                className="flip-char relative inline-block"
                data-char={char}
                style={
                  {
                    "--flip-duration": `${duration}s`,
                    "--flip-delay": `${wave}s`,
                    "--flip-iteration": loop ? "infinite" : "1",
                    transformStyle: "preserve-3d",
                  } as React.CSSProperties
                }
              >
                {char}
              </span>
            );
          });
          index += 1;
          return (
            <span key={w} className="inline-block whitespace-nowrap" style={{ transformStyle: "preserve-3d" }}>
              {chars}
              {w < words.length - 1 && <span className="inline-block">&nbsp;</span>}
            </span>
          );
        })}
      </span>
    </span>
  );
}
