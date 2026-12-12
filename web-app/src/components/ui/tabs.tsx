"use client";

import React, { useId, useRef } from "react";
import { LazyMotion, m } from "motion/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const loadMax = () => import("@/components/motion/features").then((mod) => mod.default);

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
}

/**
 * The one tab style used across the console. A WAI-ARIA tablist: arrow keys,
 * Home and End move between tabs; the active tab is the only one in the tab
 * order. The underline glides between tabs (Motion layoutId) and simply jumps
 * when reduced motion is on.
 */
export function Tabs({
  tabs,
  value,
  onChange,
  label,
  idBase,
}: {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  idBase?: string;
}) {
  const autoId = useId();
  const base = idBase ?? autoId.replace(/:/g, "");
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function focusAt(index: number) {
    const t = tabs[(index + tabs.length) % tabs.length];
    onChange(t.id);
    refs.current[t.id]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent, index: number) {
    if (e.key === "ArrowRight") { e.preventDefault(); focusAt(index + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); focusAt(index - 1); }
    else if (e.key === "Home") { e.preventDefault(); focusAt(0); }
    else if (e.key === "End") { e.preventDefault(); focusAt(tabs.length - 1); }
  }

  return (
    <LazyMotion features={loadMax}>
      <div
        role="tablist"
        aria-label={label}
        className="flex gap-1 overflow-x-auto border-b-2 border-[var(--color-ink-rule)]"
      >
        {tabs.map((t, i) => {
          const active = t.id === value;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              ref={(el) => { refs.current[t.id] = el; }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={active}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`relative flex shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-bold transition-colors ${
                active
                  ? "text-[var(--color-ink)]"
                  : "text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              }`}
            >
              {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
              {t.label}
              {typeof t.count === "number" && (
                <span className="wayfind-figure border border-[var(--color-rule)] px-1 text-[10px] font-medium text-[var(--color-muted)]">
                  {t.count}
                </span>
              )}
              {active && (
                <m.span
                  layoutId={`${base}-underline`}
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[2px] h-[3px] bg-[var(--color-accent)]"
                  transition={{ type: "spring", stiffness: 520, damping: 40 }}
                />
              )}
            </button>
          );
        })}
      </div>
    </LazyMotion>
  );
}

/** Panel paired with a tab from <Tabs>; pass the same idBase. */
export function TabPanel({
  idBase,
  id,
  children,
  className,
}: {
  idBase: string;
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <m.div
      role="tabpanel"
      id={`${idBase}-panel-${id}`}
      aria-labelledby={`${idBase}-tab-${id}`}
      tabIndex={0}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className={`outline-none ${className ?? ""}`}
    >
      {children}
    </m.div>
  );
}

/**
 * Keeps the selected tab in ?tab= so links, the command palette and reloads
 * land on it. Must render inside a <Suspense> (it reads search params).
 */
export function useTabParam(allowed: string[], fallback: string): [string, (id: string) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = params.get("tab");
  const value = fromUrl && allowed.includes(fromUrl) ? fromUrl : fallback;
  const set = React.useCallback(
    (id: string) => {
      const next = new URLSearchParams(params.toString());
      next.set("tab", id);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [params, router, pathname]
  );
  return [value, set];
}
