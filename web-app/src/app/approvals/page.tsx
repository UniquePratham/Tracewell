"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { BadgeCheck, Clock3, IdCard, ShieldX } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, INPUT_CLASS, Panel, PanelHeader, SkeletonRows } from "@/components/ui/primitives";
import { friendlyError } from "@/lib/friendly-error";

type Req = {
  id: string;
  name: string;
  email: string;
  role: string;
  serviceId: string | null;
  identityStatus: "PENDING" | "VERIFIED" | "REJECTED";
  identityNote: string | null;
  identityVerifiedAt: string | null;
  createdAt: string;
  organisation: { code: string; name: string };
};

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

export default function ApprovalsPage() {
  const reduce = useReducedMotion();
  const [data, setData] = useState<{ scope: string; pending: Req[]; decided: Req[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [rowMsg, setRowMsg] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/identity-requests", { cache: "no-store" });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(friendlyError(res.status, d.error, "We couldn't load sign-up requests."));
      return;
    }
    setError(null);
    setData(d);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function decide(r: Req, action: "approve" | "reject") {
    const note = (notes[r.id] ?? "").trim();
    if (action === "reject" && !note) {
      setRowMsg((m) => ({ ...m, [r.id]: "Add a short reason first, so the person knows what to fix." }));
      document.getElementById(`note-${r.id}`)?.focus();
      return;
    }
    const res = await fetch(`/api/identity-requests/${r.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note: note || undefined }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setRowMsg((m) => ({ ...m, [r.id]: friendlyError(res.status, d.error) }));
      return;
    }
    await load();
  }

  return (
    <AppShell title="Member approvals" subtitle="Verify the service ID of each person who asks to join your organisation">
      {error && (
        <Panel>
          <p role="alert" className="p-4 text-xs font-bold text-[var(--tone-danger-fg)]">{error}</p>
        </Panel>
      )}
      {!data ? (
        !error && <Panel><SkeletonRows rows={3} /></Panel>
      ) : (
        <div className="space-y-4">
          <Panel>
            <PanelHeader
              title={`Waiting for verification (${data.pending.length})`}
              subtitle={data.scope === "all" ? "All organisations (platform administrator)" : `Sign-ups for ${data.scope}`}
            />
            {data.pending.length === 0 ? (
              <div className="flex items-center gap-3 p-5 text-xs text-[var(--color-muted)]">
                <BadgeCheck className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
                Nobody is waiting. New sign-ups for your organisation appear here.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-rule)]">
                <AnimatePresence initial={false}>
                  {data.pending.map((r) => (
                    <m.li
                      key={r.id}
                      layout={!reduce}
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
                      className="grid gap-3 p-4 md:grid-cols-12 md:items-center"
                    >
                      <div className="flex min-w-0 items-start gap-3 md:col-span-5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[var(--tone-warning-border)] text-[var(--tone-warning-fg)]">
                          <Clock3 className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[var(--color-ink)]">{r.name}</div>
                          <div className="truncate text-[11px] text-[var(--color-muted)]">{r.email}</div>
                          <div className="truncate text-[11px] text-[var(--color-muted)]">
                            {r.role.replace(/_/g, " ").toLowerCase()} · {r.organisation.name} · asked {fmt(r.createdAt)}
                          </div>
                        </div>
                      </div>
                      <div className="md:col-span-2">
                        <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted)]">Service ID</div>
                        <div className="flex items-center gap-1.5 font-mono text-sm font-extrabold text-[var(--color-ink)]">
                          <IdCard className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
                          {r.serviceId}
                        </div>
                      </div>
                      <div className="md:col-span-5">
                        <label htmlFor={`note-${r.id}`} className="sr-only">Reason if rejecting {r.name}</label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            id={`note-${r.id}`}
                            value={notes[r.id] ?? ""}
                            onChange={(e) => {
                              setNotes((n) => ({ ...n, [r.id]: e.target.value }));
                              setRowMsg((m) => ({ ...m, [r.id]: "" }));
                            }}
                            placeholder="Reason (needed to reject)"
                            maxLength={240}
                            className={`${INPUT_CLASS} min-w-0 flex-1`}
                          />
                          <Button type="button" onClick={() => decide(r, "approve")}>
                            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Approve
                          </Button>
                          <Button type="button" variant="danger" onClick={() => decide(r, "reject")}>
                            <ShieldX className="h-3.5 w-3.5" aria-hidden="true" /> Reject
                          </Button>
                        </div>
                        {rowMsg[r.id] && (
                          <p role="alert" className="mt-1 text-[11px] font-bold text-[var(--tone-danger-fg)]">{rowMsg[r.id]}</p>
                        )}
                      </div>
                    </m.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Recent decisions" subtitle="Approvals and rejections are also written to the audit log" />
            {data.decided.length === 0 ? (
              <p className="p-4 text-xs text-[var(--color-muted)]">No decisions yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--color-rule)]">
                {data.decided.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-xs">
                    {r.identityStatus === "VERIFIED" ? (
                      <BadgeCheck className="h-4 w-4 text-[var(--color-accent)]" aria-label="Verified" />
                    ) : (
                      <ShieldX className="h-4 w-4 text-[var(--tone-danger-fg)]" aria-label="Rejected" />
                    )}
                    <span className="font-bold text-[var(--color-ink)]">{r.name}</span>
                    <span className="font-mono text-[var(--color-ink-2)]">{r.serviceId}</span>
                    <span className="text-[var(--color-muted)]">{r.organisation.code}</span>
                    <span className="text-[var(--color-muted)]">{fmt(r.identityVerifiedAt)}</span>
                    {r.identityNote && <span className="text-[var(--color-muted)]">“{r.identityNote}”</span>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
