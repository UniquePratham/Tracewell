"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, m } from "motion/react";
import {
  ClipboardPlus,
  FlaskConical,
  PackageCheck,
  ShieldCheck,
  Truck,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import { Button, INPUT_CLASS } from "@/components/ui/primitives";
import { TracewellLockup } from "@/components/brand/tracewell-mark";
import { LiquidLens } from "@/components/brand/liquid-lens";
import { clearSessionCache } from "@/components/app-shell";
import { ThemeToggle } from "@/components/theme-toggle";

const DEMO_ACCOUNTS: { role: string; org: string; email: string; icon: LucideIcon; password: string }[] = [
  { role: "Collection officer", org: "Hospital A", email: "collector@hospital-a.demo", icon: ClipboardPlus, password:"TracewellDemo#2026" },
  { role: "Transport", org: "ColdChain", email: "courier@transport.demo", icon: Truck, password:"TracewellDemo#2026" },
  { role: "Lab reception", org: "Lab B", email: "reception@lab-b.demo", icon: PackageCheck, password:"TracewellDemo#2026" },
  { role: "Lab technician", org: "Lab B", email: "tech@lab-b.demo", icon: FlaskConical, password:"TracewellDemo#2026" },
  { role: "Verifier", org: "Audit authority", email: "verifier@audit.demo", icon: ShieldCheck, password:"TracewellDemo#2026" },
  { role: "Platform admin", org: "Governance", email: "admin@tracewell.demo", icon: UserCog, password:"TracewellDemo#2026" },
];

const LABEL_CLASS = "mb-1 block text-xs font-medium text-[var(--color-ink-2)]";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("collector@hospital-a.demo");
  // Never prefill a password. A hardcoded default turns the sign-in form into a
  // one-click login for anyone who can reach the page.
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Login failed");
        return;
      }
      // Drop any cached signed-out state (e.g. from /verify) before navigating.
      clearSessionCache();
      const next = new URLSearchParams(window.location.search).get("next");
      // Only follow a same-origin relative path, never an absolute URL.
      const destination =
        next && next.startsWith("/") && !next.startsWith("//")
          ? next
          : "/dashboard";
      router.push(destination);
    } catch {
      setError("Network error during login");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[var(--color-paper)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand side: context for what signing in gives access to. */}
      <aside className="relative isolate hidden overflow-hidden border-r-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] lg:flex lg:flex-col lg:justify-between lg:p-10">
        <div aria-hidden="true" className="tw-hero-wash pointer-events-none absolute inset-0 -z-10" />
        <LiquidLens at={{ x: 0.78, y: 0.24 }} size={132} />
        <Link href="/" aria-label="TRACEWELL home" className="self-start">
          <TracewellLockup size={52} subtitle="Digital Evidence Twin" priority large />
        </Link>
        <div>
          <h2 className="text-3xl font-extrabold leading-[1.05] tracking-[-0.03em] text-[var(--color-ink)]">
            Every handover,
            <br />
            <span className="text-[var(--color-accent)]">acknowledged and on record.</span>
          </h2>
          <ul className="mt-6 space-y-2.5 text-sm text-[var(--color-ink-2)]">
            {[
              "Permissions are checked on the server for every action",
              "Each event hashes the one before it",
              "Asset ownership and credentials are recorded on Sethu",
            ].map((t) => (
              <li key={t} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 bg-[var(--color-accent)]" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <Link href="/verify" className="self-start text-xs font-bold text-[var(--color-accent)] hover:underline">
          Verify a sample without an account →
        </Link>
      </aside>

      <main id="main" className="relative flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="absolute right-4 top-3 z-20">
          <ThemeToggle />
        </div>
        <m.div
          className="w-full max-w-md"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Link href="/" aria-label="TRACEWELL home" className="mb-6 inline-block lg:hidden">
            <TracewellLockup size={44} subtitle={null} priority large />
          </Link>
          <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-[var(--color-ink)]">Operator sign in</h1>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Use your organisation account. What you can see and do depends on your role.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <AnimatePresence initial={false}>
              {error && (
                <m.div
                  key={error}
                  role="alert"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: [6, -4, 2, 0] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28 }}
                  style={{
                    backgroundColor: "var(--tone-danger-bg)",
                    borderColor: "var(--tone-danger-border)",
                    color: "var(--tone-danger-fg)",
                  }}
                  className="border-2 px-3 py-2 text-xs"
                >
                  {error}
                </m.div>
              )}
            </AnimatePresence>

            <fieldset>
              <legend className={LABEL_CLASS}>Demo accounts (fills email and password)</legend>
              <div className="grid grid-cols-2 gap-1.5">
                {DEMO_ACCOUNTS.map((acc, idx) => {
                  const Icon = acc.icon;
                  const active = acc.email === email;
                  const current = Math.max(0, DEMO_ACCOUNTS.findIndex((a) => a.email === email));
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      data-demo-chip={idx}
                      aria-pressed={active}
                      tabIndex={idx === current ? 0 : -1}
                      onClick={() => { setEmail(acc.email); setPassword(acc.password); }}
                      onFocus={() => { setEmail(acc.email); setPassword(acc.password); }}
                      onKeyDown={(e) => {
                        // Roving focus: arrows move between chips and wrap; Enter picks and signs in.
                        const n = DEMO_ACCOUNTS.length;
                        const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                        if (step) {
                          e.preventDefault();
                          const next = (idx + step + n) % n;
                          document.querySelector<HTMLButtonElement>(`[data-demo-chip="${next}"]`)?.focus();
                        } else if (e.key === "Enter") {
                          e.preventDefault();
                          setEmail(acc.email);
                          setPassword(acc.password);
                          const form = e.currentTarget.form;
                          window.setTimeout(() => form?.requestSubmit(), 0);
                        }
                      }}
                      className={`wayfind-btn flex min-w-0 items-center gap-2 border-2 px-2.5 py-2 text-left ${
                        active
                          ? "border-[var(--color-accent)] bg-[var(--color-paper-3)] text-[var(--color-ink)]"
                          : "border-[var(--color-rule)] bg-[var(--color-paper-3)] text-[var(--color-ink-2)] hover:border-[var(--color-ink-rule)]"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? "text-[var(--color-accent)]" : "text-[var(--color-muted)]"}`}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-bold">{acc.role}</span>
                        <span className="block truncate text-[10px] text-[var(--color-muted)]">{acc.org}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="login-email" className={LABEL_CLASS}>
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="login-password" className={LABEL_CLASS}>
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t-2 border-[var(--color-rule)] pt-4 text-xs text-[var(--color-muted)]">
            <Link href="/register" className="font-bold text-[var(--color-accent)] hover:underline">
              Register new operator
            </Link>
            <Link href="/verify" className="hover:underline">
              Public verification portal
            </Link>
          </div>
        </m.div>
      </main>
    </div>
  );
}
