"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Command, Search, X } from "lucide-react";
import type { UserRole } from "@prisma/client";
import { loadSession } from "@/components/app-shell";
import { canSee } from "@/lib/navigation";
import { hasPermission, type Permission } from "@/lib/rbac";

interface PaletteItem {
  id: string;
  label: string;
  category: string;
  href: string;
  keywords: string;
  /** Hidden unless the signed-in role holds (any of) this permission. */
  permission?: Permission | Permission[];
}

const STATIC_ROUTES: PaletteItem[] = [
  { id: "dash", label: "Organisation Dashboard", category: "Operations", href: "/dashboard", keywords: "home metrics overview" },
  { id: "reg", label: "Sample Registry", category: "Operations", href: "/samples", keywords: "list search samples specimens", permission: "sample:read" },
  { id: "new", label: "Register New Sample", category: "Operations", href: "/samples?new=1", keywords: "create onboard collection", permission: "sample:register" },
  { id: "scan", label: "Scan a QR code", category: "Operations", href: "/scan", keywords: "camera barcode opaque upload", permission: "sample:read" },
  { id: "trf-new", label: "Send a custody transfer", category: "Custody", href: "/transfers?tab=send", keywords: "dispatch initiate handover", permission: "transfer:initiate" },
  { id: "trf-rcv", label: "Receive or pick up a transfer", category: "Custody", href: "/transfers?tab=receive", keywords: "accept reject mismatch pickup courier", permission: ["transfer:receive", "transfer:pickup"] },
  { id: "lin", label: "Sample Lineage Explorer", category: "Custody", href: "/lineage", keywords: "aliquot split parent child", permission: "sample:read" },
  { id: "ev", label: "Evidence & Telemetry Vault", category: "Custody", href: "/evidence", keywords: "vultr s3 sha256 sensor", permission: "evidence:read" },
  { id: "test", label: "Testing & Results", category: "Custody", href: "/testing", keywords: "lab assay calibration", permission: "sample:process_and_test" },
  { id: "inc", label: "Error & Incident Centre", category: "Trust", href: "/incidents", keywords: "blocked alert resolve", permission: "incident:read" },
  { id: "cred", label: "Sethu Credentials & Outbox", category: "Trust", href: "/credentials", keywords: "did schema vc revoke", permission: "sethu:issue_credential" },
  { id: "ver", label: "Public Verification Portal", category: "Trust", href: "/verify", keywords: "independent audit nonce" },
  { id: "org", label: "Organisations", category: "Administration", href: "/admin?tab=organisations", keywords: "did hospital lab", permission: "admin:organisations" },
  { id: "aud", label: "Audit Logs", category: "Administration", href: "/admin?tab=audit-logs", keywords: "security history", permission: "admin:audit_logs" },
  { id: "set", label: "Settings & Workflow Templates", category: "Account", href: "/settings", keywords: "health thresholds", permission: "admin:templates" },
];

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<UserRole | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadSession().then((s) => {
      if (!cancelled) setRole((s?.role as UserRole) ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Same permission table as the sidebar and the API: no shortcut to a page
  // the role would be refused on.
  const routes = useMemo(
    () => (role ? STATIC_ROUTES.filter((r) => canSee(role, r.permission, hasPermission)) : STATIC_ROUTES.filter((r) => !r.permission)),
    [role]
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? routes
      : routes.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            item.keywords.toLowerCase().includes(q)
        );

    const trimmedUpper = query.trim().toUpperCase();
    if (/^TW-/.test(trimmedUpper) || query.trim().startsWith("twq_")) {
      return [
        {
          id: "jump-twin",
          label: `Open Digital Twin: ${query.trim()}`,
          category: "Direct Sample Lookup",
          href: `/samples/${encodeURIComponent(query.trim())}`,
          keywords: "",
        },
        {
          id: "jump-verify",
          label: `Verify Public Proof: ${query.trim()}`,
          category: "Direct Verification",
          href: `/verify?token=${encodeURIComponent(query.trim())}`,
          keywords: "",
        },
        ...list,
      ];
    }
    return list;
  }, [query, routes]);

  function navigateTo(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open command palette"
        className="wayfind-btn inline-flex items-center gap-2 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
      >
        <Command className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Jump</span>
        <kbd className="border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-1 text-[10px]">
          Ctrl+K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <div className="w-full max-w-lg border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-3 py-2">
              <Search className="h-4 w-4 text-[var(--color-muted)]" />
              <input
                type="text"
                autoFocus
                aria-label="Search routes or enter a sample code"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filtered[0]) {
                    e.preventDefault();
                    navigateTo(filtered[0].href);
                  }
                }}
                placeholder="Type a page name or sample code (e.g. TW-001)..."
                className="w-full bg-transparent px-1 py-0.5 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus)]"
              />
              <button
                type="button"
                aria-label="Close command palette"
                onClick={() => setOpen(false)}
                className="border border-[var(--color-rule)] p-1 text-[var(--color-muted)] hover:text-[var(--color-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="max-h-72 divide-y divide-[var(--color-rule)] overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="p-4 text-xs text-[var(--color-muted)]">
                  No matching destinations.
                </div>
              ) : (
                filtered.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.href)}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs hover:bg-[var(--color-paper-2)]"
                  >
                    <span className="font-medium text-[var(--color-ink)]">
                      {item.label}
                    </span>
                    <span className="border border-[var(--color-rule)] bg-[var(--color-paper)] px-1.5 py-0.5 text-[10px] text-[var(--color-muted)]">
                      {item.category}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
