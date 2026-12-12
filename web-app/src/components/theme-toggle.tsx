"use client";

/**
 * The Light/Dark toggle used on public pages. Same saved preference
 * ("tracewell-theme" in localStorage) and same look as the console header's
 * toggle; the inline script in the root layout applies it before first paint.
 */
import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [night, setNight] = useState(false);
  useEffect(() => {
    setNight(document.documentElement.dataset.theme === "night");
  }, []);

  function toggle() {
    const next = !night;
    setNight(next);
    const root = document.documentElement;
    root.classList.add("tw-theme-switching");
    window.setTimeout(() => root.classList.remove("tw-theme-switching"), 50);
    if (next) root.dataset.theme = "night";
    else delete root.dataset.theme;
    try {
      window.localStorage.setItem("tracewell-theme", next ? "dark" : "light");
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={night ? "Switch to light mode" : "Switch to dark mode"}
      title={night ? "Dark mode on: switch to light mode" : "Light mode on: switch to dark mode"}
      className={`wayfind-btn inline-flex items-center gap-1 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2 py-1 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] ${className}`}
    >
      <span className="tw-when-light inline-flex items-center gap-1">
        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Light</span>
      </span>
      <span className="tw-when-dark items-center gap-1">
        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Dark</span>
      </span>
    </button>
  );
}
