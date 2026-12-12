"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "motion/react";
import { MoreHorizontal } from "lucide-react";

export interface MenuAction {
  label: string;
  href?: string;
  onSelect?: () => void;
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;
  disabled?: boolean;
}

/**
 * "More actions" menu (WAI-ARIA menu button). Opens with click, Enter, Space
 * or ArrowDown; arrows move, Escape closes and returns focus to the button.
 */
export function OverflowMenu({
  actions,
  label = "More actions",
  align = "right",
}: {
  actions: MenuAction[];
  label?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, "");
  const enabled = actions.filter((a) => !a.disabled);

  useEffect(() => {
    if (!open) return;
    const first = menuRef.current?.querySelector<HTMLElement>("[role=menuitem]");
    first?.focus();
    function onDoc(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function close(focusButton = true) {
    setOpen(false);
    if (focusButton) btnRef.current?.focus();
  }

  function onMenuKey(e: React.KeyboardEvent) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); items[items.length - 1]?.focus(); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") { setOpen(false); }
  }

  if (enabled.length === 0) return null;

  const itemClass =
    "flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[var(--color-ink)] outline-none hover:bg-[var(--color-paper-2)] focus:bg-[var(--color-paper-2)]";

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); } }}
        className="wayfind-btn inline-flex items-center gap-1.5 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-3 py-1.5 text-xs font-bold text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
      >
        <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </button>
      <AnimatePresence>
        {open && (
          <m.div
            ref={menuRef}
            id={`${id}-menu`}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKey}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className={`absolute z-40 mt-1 min-w-[220px] origin-top border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] py-1 shadow-[var(--shadow-card)] ${align === "right" ? "right-0" : "left-0"}`}
          >
            {enabled.map((a) => {
              const Icon = a.icon;
              const content = (
                <>
                  {Icon && <Icon className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />}
                  {a.label}
                </>
              );
              return a.href ? (
                <Link key={a.label} href={a.href} role="menuitem" tabIndex={-1} className={itemClass} onClick={() => close(false)}>
                  {content}
                </Link>
              ) : (
                <button key={a.label} type="button" role="menuitem" tabIndex={-1} className={itemClass} onClick={() => { close(); a.onSelect?.(); }}>
                  {content}
                </button>
              );
            })}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
