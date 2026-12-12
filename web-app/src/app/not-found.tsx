import { ThemeToggle } from "@/components/theme-toggle";
import type { Metadata } from "next";
import Link from "next/link";
import { TracewellLockup } from "@/components/brand/tracewell-mark";
import { LostSamplePanel } from "@/components/status/lost-sample-panel";

export const metadata: Metadata = { title: "Not found · TRACEWELL" };

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
      <header className="border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)]">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" aria-label="TRACEWELL home">
            <TracewellLockup size={40} subtitle={null} />
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" className="tw-hero-wash flex flex-1 items-center justify-center">
        <LostSamplePanel />
      </main>
    </div>
  );
}
