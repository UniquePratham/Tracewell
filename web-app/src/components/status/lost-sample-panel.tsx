"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LayoutDashboard, Home, QrCode, ScanLine } from "lucide-react";
import { ElementTileArt } from "./element-tile-art";

/**
 * Friendly "not in the chain of custody" state. Shows the dashboard to signed-in
 * operators and the home page to everyone else.
 */
export function LostSamplePanel({
  code = "404",
  title = "This sample left the chain of custody",
  body = "The page you asked for is not on record. It may have been moved, or the link was typed incorrectly. Nothing was changed.",
  headingLevel = 1,
}: {
  code?: string;
  title?: string;
  body?: string;
  headingLevel?: 1 | 2;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => !cancelled && setSignedIn(r.ok))
      .catch(() => !cancelled && setSignedIn(false));
    return () => {
      cancelled = true;
    };
  }, []);
  const H = headingLevel === 1 ? "h1" : "h2";
  const btn = "wayfind-btn inline-flex items-center gap-2 border-2 px-4 py-2.5 text-xs font-extrabold";

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-12 text-center">
      <ElementTileArt code={code} />
      <div className="wayfind-figure mt-6 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--color-accent)]">
        Error {code}
      </div>
      <H className="mt-2 text-2xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--color-ink)] sm:text-3xl">{title}</H>
      <p className="mt-3 max-w-md text-sm leading-6 text-[var(--color-ink-2)]">{body}</p>
      <nav aria-label="Where to go next" className="mt-6 flex flex-wrap justify-center gap-2.5">
        {signedIn ? (
          <Link href="/dashboard" className={`${btn} border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-hover)]`}>
            <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
            Go to dashboard
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <Link href="/" className={`${btn} border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-hover)]`}>
            <Home className="h-3.5 w-3.5" aria-hidden="true" />
            Back to home
          </Link>
        )}
        <Link href="/verify" className={`${btn} border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]`}>
          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
          Verify a sample
        </Link>
        {signedIn && (
          <Link href="/scan" className={`${btn} border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]`}>
            <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
            Scan a QR
          </Link>
        )}
      </nav>
    </div>
  );
}
