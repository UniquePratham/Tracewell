"use client";

import { useEffect } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { RotateCcw } from "lucide-react";
import { LostSamplePanel } from "@/components/status/lost-sample-panel";

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" className="relative flex min-h-screen flex-col items-center justify-center bg-[var(--color-paper)] text-[var(--color-ink)]">
      <div className="absolute right-4 top-3">
        <ThemeToggle />
      </div>
      <LostSamplePanel
        code="500"
        title="Something broke the chain on our side"
        body="This page hit an unexpected error. Your records are safe; nothing was written. Try again, or go somewhere else below."
      />
      <button
        type="button"
        onClick={reset}
        className="wayfind-btn -mt-6 inline-flex items-center gap-2 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-4 py-2 text-xs font-bold text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        Try again
      </button>
    </main>
  );
}
