"use client";

/**
 * A liquid-glass lens that follows the cursor over a hero section, using liquid-glass-js
 * (MIT, https://github.com/eamonliu/liquid-glass-js): real refraction of a clone
 * of the section, so dragging it over the custody figure magnifies it.
 *
 * It only runs on large screens with a fine pointer, when the user has not asked
 * for reduced motion or reduced transparency. Everywhere else a static CSS glass
 * disc (.tw-lens-fallback) sits in the same spot. The lens is decorative: it is
 * hidden from assistive technology and its cloned content is inert, so the
 * keyboard never reaches the copy.
 */
import React, { useEffect, useRef, useState } from "react";

type Props = {
  /** Size of the lens in CSS px. */
  size?: number;
  /** Starting position inside the section, as fractions of its width and height. */
  at?: { x: number; y: number };
  /** Layer under the sticky header (z-30). */
  zIndex?: number;
};

const QUERY = "(min-width: 1024px) and (pointer: fine)";
const QUIET = "(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)";

export function LiquidLens({ size = 132, at = { x: 0.82, y: 0.22 }, zIndex = 25 }: Props) {
  const marker = useRef<HTMLSpanElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const section = marker.current?.parentElement;
    if (!section) return;
    const wide = window.matchMedia(QUERY);
    const quiet = window.matchMedia(QUIET);

    let glass: import("liquid-glass-js").LiquidGlass | null = null;
    let offset = { x: 0, y: 0 };
    // Where the lens rests and where it should be. While the pointer is over the
    // section the lens sits on it with no smoothing (one write per frame); when
    // the pointer leaves, it eases back to rest.
    let rest = { x: 0, y: 0 };
    let target = { x: 0, y: 0 };
    let frame = 0;
    let follow = false;
    let cancelled = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const cleanups: Array<() => void> = [];

    const place = () => {
      if (!glass) return;
      const r = section.getBoundingClientRect();
      const x = r.left + offset.x;
      const y = r.top + offset.y;
      glass.moveTo(x, y);
      // Hide the lens once it would leave its section (for example under the header).
      const header = document.querySelector("header.sticky")?.getBoundingClientRect().bottom ?? 0;
      const inside = y >= Math.max(r.top, header) && y + size <= r.bottom && x >= r.left && x + size <= r.right;
      const parts = glass as unknown as { lensEl: HTMLElement; glassEl: HTMLElement };
      for (const el of [parts.lensEl, parts.glassEl]) {
        el.style.visibility = inside ? "visible" : "hidden";
      }
    };

    const start = async () => {
      if (glass || !wide.matches || quiet.matches) return;
      const mod = await import("liquid-glass-js");
      if (cancelled || glass) return;
      const LiquidGlass = mod.LiquidGlass ?? mod.default;
      const r = section.getBoundingClientRect();
      rest = {
        x: Math.round(Math.min(Math.max(r.width * at.x - size / 2, 8), r.width - size - 8)),
        y: Math.round(Math.min(Math.max(r.height * at.y - size / 2, 8), r.height - size - 8)),
      };
      offset = { ...rest };
      target = { ...rest };
      glass = new LiquidGlass({
        background: section,
        width: size,
        height: size,
        radius: size / 2,
        scale: 38,
        depth: 22,
        curvature: 3,
        convexity: 1,
        chroma: 0.08,
        blur: 0,
        glow: 0.35,
        edge: 0.7,
        tint: 0,
        zIndex,
        draggable: false,
        x: r.left + offset.x,
        y: r.top + offset.y,
      });
      const g = glass as unknown as { lensEl: HTMLElement; glassEl: HTMLElement };
      g.lensEl.setAttribute("aria-hidden", "true");
      g.lensEl.inert = true;
      g.glassEl.setAttribute("aria-hidden", "true");
      // The lens never takes clicks: links and buttons under it keep working.
      g.glassEl.style.pointerEvents = "none";
      setLive(true);
      place();
      // The hero animates in; take a fresh snapshot once it has settled.
      settle = setTimeout(() => glass?.refresh(), 3200);
    };

    const ease = () => {
      frame = 0;
      if (!glass) return;
      const dx = target.x - offset.x;
      const dy = target.y - offset.y;
      if (follow || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)) {
        offset = { ...target };
        place();
        return;
      }
      offset = { x: offset.x + dx * 0.18, y: offset.y + dy * 0.18 };
      place();
      frame = requestAnimationFrame(ease);
    };
    const aim = (next: { x: number; y: number }, onPointer: boolean) => {
      target = next;
      follow = onPointer;
      if (!frame) frame = requestAnimationFrame(ease);
    };
    const onPointer = (e: PointerEvent) => {
      if (!glass || e.pointerType !== "mouse") return;
      // Use the newest of any coalesced events, so the lens sits on the pointer.
      const last = e.getCoalescedEvents?.().at(-1) ?? e;
      const r = section.getBoundingClientRect();
      const over =
        last.clientX >= r.left && last.clientX <= r.right && last.clientY >= r.top && last.clientY <= r.bottom;
      // A canvas cannot be cloned into the lens, so it rests away from one.
      const skip = (e.target as Element | null)?.closest?.("canvas, [data-lens-skip]");
      if (!over || skip) return aim(rest, false);
      aim(
        {
          x: Math.min(Math.max(last.clientX - r.left - size / 2, 8), r.width - size - 8),
          y: Math.min(Math.max(last.clientY - r.top - size / 2, 8), r.height - size - 8),
        },
        true
      );
    };
    const onLeave = () => aim(rest, false);
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    cleanups.push(() => window.removeEventListener("pointermove", onPointer));
    cleanups.push(() => document.documentElement.removeEventListener("pointerleave", onLeave));
    cleanups.push(() => cancelAnimationFrame(frame));

    const stop = () => {
      glass?.destroy();
      glass = null;
      setLive(false);
    };

    const onChange = () => (wide.matches && !quiet.matches ? void start() : stop());
    wide.addEventListener("change", onChange);
    quiet.addEventListener("change", onChange);
    cleanups.push(() => wide.removeEventListener("change", onChange));
    cleanups.push(() => quiet.removeEventListener("change", onChange));

    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    cleanups.push(() => window.removeEventListener("scroll", place, true));
    cleanups.push(() => window.removeEventListener("resize", place));

    // Re-clone when the theme changes, so the lens shows the current colours.
    const themeWatch = new MutationObserver(() => glass?.refresh());
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    cleanups.push(() => themeWatch.disconnect());

    void start();
    return () => {
      cancelled = true;
      clearTimeout(settle);
      for (const c of cleanups) c();
      stop();
    };
  }, [size, at.x, at.y, zIndex]);

  return (
    <>
      <span ref={marker} hidden />
      {!live && (
        <span
          aria-hidden="true"
          className="tw-lens-fallback pointer-events-none absolute"
          style={{
            width: size * 0.8,
            height: size * 0.8,
            left: `calc(${at.x * 100}% - ${(size * 0.8) / 2}px)`,
            top: `calc(${at.y * 100}% - ${(size * 0.8) / 2}px)`,
          }}
        />
      )}
    </>
  );
}
