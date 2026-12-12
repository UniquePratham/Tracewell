import type React from "react";

/**
 * TRACEWELL brand mark: the animated lab logo (public/logo.gif).
 *
 * The GIF is an 800x450 canvas with the artwork in the middle on a white
 * background, so it is cropped to a square around the artwork and shown on a
 * white tile in both light and dark mode. Visitors who ask for reduced motion
 * get a still of the final frame (same 16:9 canvas) instead.
 *
 * The artwork occupies x 340-565, y 15-400 of the 800x450 canvas. Scale the GIF
 * so the artwork's height (plus a little air) fills the tile, centred on it.
 */
function artFrame(size: number): React.CSSProperties {
  const height = size * (450 / 400);
  const width = height * (800 / 450);
  return {
    width,
    height,
    left: size / 2 - (452 / 800) * width,
    top: size / 2 - (208 / 450) * height,
  };
}

export function TracewellMark({
  size = 32,
  className = "",
  priority = false,
  alt = "TRACEWELL",
}: {
  size?: number;
  className?: string;
  priority?: boolean;
  /** Use "" when the name is already written next to the mark. */
  alt?: string;
  /** Kept for compatibility; the logo looks the same on every surface. */
  tone?: "ink" | "paper" | "auto";
}) {
  return (
    <span
      className={`inline-block shrink-0 overflow-hidden rounded-[4px] border border-[var(--color-rule)] bg-white ${className}`}
      style={{ width: size, height: size }}
    >
      <picture>
        <source srcSet="/brand/logo-static.png" media="(prefers-reduced-motion: reduce)" />
        <img
          src="/logo.gif"
          alt={alt}
          width={Math.round(size * (450 / 400) * (800 / 450))}
          height={Math.round(size * (450 / 400))}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="relative block max-w-none"
          style={artFrame(size)}
        />
      </picture>
    </span>
  );
}

export function TracewellLockup({
  size = 32,
  subtitle = "Digital Evidence Twin",
  tone = "auto",
  priority = false,
  large = false,
}: {
  size?: number;
  subtitle?: string | null;
  tone?: "ink" | "paper" | "auto";
  priority?: boolean;
  /** Bigger wordmark to stay in proportion with a large mark (homepage header). */
  large?: boolean;
}) {
  const titleClass =
    tone === "paper" ? "text-[var(--color-paper)]" : "text-[var(--color-ink)]";
  const subtitleClass =
    tone === "paper"
      ? "text-[var(--color-paper)] opacity-70"
      : "text-[var(--color-muted)]";

  return (
    <span className={`flex items-center ${large ? "gap-3" : "gap-2.5"}`}>
      {/* The wordmark beside it already names the brand, so the image is decorative here. */}
      <TracewellMark size={size} priority={priority} alt="" />
      <span className="min-w-0">
        <span
          className={`block font-extrabold leading-tight tracking-tight ${large ? "text-base sm:text-xl" : "text-sm"} ${titleClass}`}
        >
          TRACEWELL
        </span>
        {subtitle && (
          <span className={`block leading-tight ${large ? "text-[11px] sm:text-xs" : "text-[11px]"} ${subtitleClass}`}>
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
