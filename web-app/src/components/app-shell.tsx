"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  FileSearch,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ScanLine,
  Settings,
  ShieldCheck,
  Sun,
  TestTubes,
  X,
} from "lucide-react";
import { CommandPalette } from "./command-palette";
import { TracewellLockup } from "./brand/tracewell-mark";
import { StatusBadge, toneForStatus } from "./ui/primitives";
import { navGroupsForRole, SCAN_PERMISSION, SETTINGS_PERMISSION } from "@/lib/navigation";
import { hasPermission } from "@/lib/rbac";
import type { UserRole } from "@prisma/client";

const NAV_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "/dashboard": LayoutDashboard,
  "/samples": TestTubes,
  "/transfers": ArrowLeftRight,
  "/lineage": GitBranch,
  "/evidence": FileSearch,
  "/testing": Activity,
  "/incidents": AlertTriangle,
  "/credentials": ShieldCheck,
  "/verify": ShieldCheck,
  "/admin": Building2,
};

export interface UserSession {
  userId: string;
  name: string;
  email: string;
  role: string;
  organisationId?: string;
  organisationCode: string;
  organisationName: string;
}

/**
 * Session cache shared across mounts.
 *
 * Every route renders its own `AppShell`, so navigating remounts the shell. A
 * per-mount fetch meant the sidebar rendered "Sign in" for the duration of the
 * request on every tab switch. Caching the resolved session removes that flash
 * and the redundant request.
 */
let cachedSession: UserSession | null | undefined;
let sessionRequest: Promise<UserSession | null> | null = null;

export function loadSession(): Promise<UserSession | null> {
  if (cachedSession !== undefined) return Promise.resolve(cachedSession);
  if (sessionRequest) return sessionRequest;

  sessionRequest = fetch("/api/auth/me")
    .then(async (r) => {
      if (!r.ok) return null;
      const d = await r.json();
      return (d?.user as UserSession) ?? null;
    })
    .catch(() => null)
    .then((user) => {
      cachedSession = user;
      sessionRequest = null;
      return user;
    });

  return sessionRequest;
}

/** Called on sign-out so the next mount does not reuse a stale session. */
export function clearSessionCache() {
  cachedSession = undefined;
  sessionRequest = null;
}

/**
 * The one sign-out path for every entry point. A full navigation (not the
 * client router) drops the router cache and the console layout, so nothing
 * signed-in survives, and replace() keeps the console page out of history.
 */
export async function signOutToLogin() {
  await fetch("/api/auth/logout", {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
  }).catch(() => null);
  clearSessionCache();
  window.location.replace("/login");
}

export function AppShell({
  title,
  subtitle,
  fill = false,
  children,
}: {
  title: string;
  subtitle?: string;
  /** When true the page manages its own internal scrolling and fills the viewport. */
  fill?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // Seed from the cache so a remount renders the account block immediately
  // instead of flashing "Sign in" while the request is in flight.
  const [user, setUser] = useState<UserSession | null>(
    cachedSession ?? null
  );
  const [sessionResolved, setSessionResolved] = useState(
    cachedSession !== undefined
  );
  const [sethuStatus, setSethuStatus] = useState<string>("CHECKING");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [nightMode, setNightMode] = useState(false);

  // Navigation is filtered by the signed-in role. Before the session resolves
  // we show the read-only subset so no privileged link flashes for a role that
  // cannot use it.
  const role = user?.role as UserRole | undefined;
  const canScan = !!role && hasPermission(role, SCAN_PERMISSION);
  const canSettings = !!role && hasPermission(role, SETTINGS_PERMISSION);
  const navGroups = navGroupsForRole(
    (user?.role as UserRole | undefined) ?? "INDEPENDENT_VERIFIER",
    hasPermission
  );

  useEffect(() => {
    const saved = window.localStorage.getItem("tracewell-theme");
    // "night" is the value stored before the light/dark rename.
    const isNight = saved === "dark" || saved === "night";
    setNightMode(isNight);
    if (isNight) document.documentElement.dataset.theme = "night";
    else delete document.documentElement.dataset.theme;
  }, []);

  useEffect(() => {
    let cancelled = false;

    void loadSession().then((session) => {
      if (cancelled) return;
      setUser(session);
      setSessionResolved(true);
    });

    // The cached snapshot is free. If the server has not talked to Sethu yet,
    // ask it to ping once so the badge reports a real result, never a default.
    fetch("/api/sethu/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) =>
        d?.snapshot?.status === "NOT_CHECKED"
          ? fetch("/api/sethu/health?live=1").then((r) => (r.ok ? r.json() : d))
          : d
      )
      .then((d) => {
        if (!cancelled && d?.snapshot?.status) setSethuStatus(d.snapshot.status);
      })
      .catch(() => {
        if (!cancelled) setSethuStatus("UNREACHABLE");
      });

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  function toggleTheme() {
    const next = !nightMode;
    setNightMode(next);
    // Switch every colour at once: without this, controls with a colour
    // transition briefly keep the old mode's colours.
    const root = document.documentElement;
    root.classList.add("tw-theme-switching");
    window.setTimeout(() => root.classList.remove("tw-theme-switching"), 50);
    if (next) {
      document.documentElement.dataset.theme = "night";
      window.localStorage.setItem("tracewell-theme", "dark");
    } else {
      delete document.documentElement.dataset.theme;
      window.localStorage.setItem("tracewell-theme", "light");
    }
  }

  async function handleLogout() {
    await signOutToLogin();
  }

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col border-r-2 border-[var(--color-ink-rule)] bg-[var(--color-rail-bg)] text-[var(--color-rail-fg)]">
      <div className="flex shrink-0 items-center justify-between border-b-2 border-[var(--color-ink-rule)] px-4 py-3.5">
        <Link href="/" className="flex items-center gap-2.5">
          <TracewellLockup size={30} subtitle="Digital Evidence Twin" />
        </Link>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
          className="border border-[var(--color-ink-rule)] p-1 opacity-80 hover:opacity-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Only the nav scrolls; the brand and the account block stay pinned. */}
      <nav
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2.5 py-3"
        aria-label="Main navigation"
      >
        {navGroups.map((group) => (
          <div key={group.title}>
            <div className="px-2 pb-1 text-[11px] font-medium text-[var(--color-rail-muted)]">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" &&
                    pathname.startsWith(item.href + "/"));
                const Icon = NAV_ICONS[item.href] ?? LayoutDashboard;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`wayfind-btn flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-medium ${
                      active
                        ? "bg-[var(--color-rail-active-bg)] text-[var(--color-rail-active-fg)] font-bold"
                        : "opacity-85 hover:bg-[var(--color-rail-hover)] hover:opacity-100"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t-2 border-[var(--color-ink-rule)] p-3">
        {user ? (
          <div className="space-y-2">
            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              aria-current={pathname === "/profile" ? "page" : undefined}
              title="Your profile and service ID"
              className="wayfind-btn block border border-[var(--color-ink-rule)] bg-[var(--color-rail-card)] px-2.5 py-2 hover:bg-[var(--color-rail-hover)]"
            >
              <div className="truncate text-xs font-bold">{user.name}</div>
              <div className="mt-0.5 truncate text-[11px] text-[var(--color-rail-muted)]">
                {user.role} ({user.organisationCode}) · Profile
              </div>
            </Link>
            <div className="flex gap-1.5">
              {canSettings && (
                <Link
                  href="/settings"
                  onClick={() => setMobileOpen(false)}
                  aria-current={pathname === "/settings" ? "page" : undefined}
                  className="wayfind-btn flex flex-1 items-center justify-center gap-1.5 border border-[var(--color-ink-rule)] px-2 py-1.5 text-xs hover:bg-[var(--color-rail-hover)]"
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                  Settings
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="wayfind-btn flex flex-1 items-center justify-center gap-1.5 border border-[var(--color-ink-rule)] px-2 py-1.5 text-xs hover:bg-[var(--color-rail-hover)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        ) : sessionResolved ? (
          <Link
            href="/login"
            className="wayfind-btn block w-full border-2 border-[var(--color-accent)] bg-[var(--color-accent)] px-3 py-1.5 text-center text-xs font-bold text-[var(--color-accent-ink)]"
          >
            Sign in
          </Link>
        ) : (
          // Placeholder of the same height while the session resolves, so the
          // rail never shows "Sign in" to a signed-in operator.
          <div
            aria-hidden="true"
            className="h-[62px] border border-[var(--color-ink-rule)] bg-[var(--color-rail-card)]"
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-[var(--color-paper)] text-[var(--color-ink)]">
      <aside className="hidden h-full w-64 shrink-0 lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="h-full w-64">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Dismiss navigation drawer"
            className="flex-1 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-4 py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="border-2 border-[var(--color-ink-rule)] p-1.5 text-[var(--color-ink)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold tracking-tight text-[var(--color-ink)]">
                {title}
              </h1>
              {subtitle && (
                <p className="truncate text-xs text-[var(--color-muted)]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canScan && (
              <Link
                href="/scan"
                aria-current={pathname === "/scan" ? "page" : undefined}
                className="wayfind-btn inline-flex items-center gap-1.5 border-2 border-[var(--color-accent)] bg-[var(--color-accent)] px-2.5 py-1 text-xs font-bold text-[var(--color-accent-ink)] hover:bg-[var(--color-accent-hover)]"
              >
                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Scan QR</span>
                <span className="sr-only sm:hidden">Scan QR</span>
              </Link>
            )}
            <CommandPalette />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={nightMode ? "Switch to light mode" : "Switch to dark mode"}
              title={nightMode ? "Dark mode on: switch to light mode" : "Light mode on: switch to dark mode"}
              className="wayfind-btn inline-flex items-center gap-1 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2 py-1 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
            >
              {/* Shows the CURRENT mode. Driven by CSS on data-theme so it is right from first paint. */}
              <span className="tw-when-light inline-flex items-center gap-1">
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Light</span>
              </span>
              <span className="tw-when-dark items-center gap-1">
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Dark</span>
              </span>
            </button>
            <div className="flex items-center gap-1.5 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-2 py-0.5">
              <span className="text-[11px] font-medium text-[var(--color-muted)]">
                Sethu
              </span>
              <StatusBadge
                label={sethuStatus}
                tone={toneForStatus(sethuStatus)}
                mono
              />
            </div>
          </div>
        </header>

        {/* The only scrolling region in the shell. Pages that manage their own
            internal scrolling opt out with `fill`. */}
        <main
          className={
            fill
              ? "min-h-0 flex-1 overflow-hidden"
              : "min-h-0 flex-1 overflow-y-auto"
          }
        >
          <div
            className={
              fill
                ? "mx-auto flex h-full w-full max-w-[1440px] flex-col p-4 lg:p-6"
                : "mx-auto w-full max-w-[1440px] p-4 lg:p-6"
            }
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
