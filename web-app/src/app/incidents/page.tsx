"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { UserRole } from "@prisma/client";
import { AppShell, loadSession } from "@/components/app-shell";
import { hasPermission } from "@/lib/rbac";
import { ChartFigure, humanize } from "@/components/charts/chart-figure";
import { BarList } from "@/components/charts/bar-list";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  SkeletonRows,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";

interface IncidentRow {
  id: string;
  errorType: string;
  severity: string;
  workflowStage: string | null;
  whatWentWrong: string;
  whyBlocked: string;
  howToResolve: string;
  resolutionStatus: string;
  resolutionNotes: string | null;
  detectedAt: string;
  sample?: { sampleCode: string } | null;
  organisation?: { code: string; name: string } | null;
  resolvedBy?: { name: string } | null;
}

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const canResolve = !!role && hasPermission(role, "incident:resolve");

  async function loadIncidents() {
    setLoading(true);
    const res = await fetch("/api/incidents");
    if (res.ok) {
      const d = await res.json();
      setIncidents(d.incidents ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadSession().then((sess) => setRole((sess?.role as UserRole) ?? null));
    void loadIncidents();
  }, []);

  async function resolveIncident(
    id: string,
    resolutionStatus: "RESOLVED" | "DISMISSED",
    restoreSealIntact = false
  ) {
    setMsg(null);
    // The operator's own words are the audit record; never substitute a
    // pre-written attestation when they typed nothing.
    const resolutionNotes = notesById[id]?.trim() ?? "";
    if (resolutionNotes.length < 4) {
      setMsg("Write what you checked before resolving or dismissing (at least 4 characters).");
      return;
    }
    const res = await fetch(`/api/incidents/${id}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resolutionStatus, resolutionNotes, restoreSealIntact }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(friendlyError(res.status, d.error, "Failed to update incident"));
    } else {
      setMsg("Incident resolved and append-only resolution event recorded.");
    }
    await loadIncidents();
  }

  return (
    <AppShell
      title="Accidental error and incident centre"
      subtitle="Every blocked error explains what went wrong, why it was blocked, and how an authorised officer resolves it"
    >
      <div className="space-y-4">
        {msg && (
          <div
            role="status"
            style={{
              backgroundColor: "var(--tone-info-bg)",
              borderColor: "var(--tone-info-border)",
              color: "var(--tone-info-fg)",
            }}
            className="border-2 px-4 py-2 text-xs"
          >
            {msg}
          </div>
        )}

        {incidents.length > 0 && <IncidentCharts incidents={incidents} />}

        <Panel>
          <PanelHeader title={`Error prevention incidents (${incidents.length})`} />
          {loading ? (
            <SkeletonRows rows={4} />
          ) : (
            <div className="divide-y divide-[var(--color-rule)]">
              {incidents.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--color-muted)]">
                  No incidents recorded.
                </div>
              ) : (
                incidents.map((inc) => (
                  <div key={inc.id} className="space-y-2 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge label={inc.errorType} tone="danger" mono />
                        <StatusBadge label={inc.severity} tone={toneForStatus(inc.severity)} mono />
                        <StatusBadge
                          label={inc.resolutionStatus}
                          tone={toneForStatus(inc.resolutionStatus)}
                          mono
                        />
                        {inc.sample && (
                          <Link
                            href={`/samples/${encodeURIComponent(inc.sample.sampleCode)}`}
                            className="font-bold text-[var(--color-accent)] hover:underline"
                          >
                            {inc.sample.sampleCode}
                          </Link>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] text-[var(--color-muted)]">
                        <span>{inc.organisation?.code ?? "Unassigned"}</span>
                        <span>Stage: {inc.workflowStage ?? "N/A"}</span>
                        <span>{new Date(inc.detectedAt).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="font-bold text-[var(--color-ink)]">{inc.whatWentWrong}</div>
                    <div className="text-[var(--color-ink-2)]">
                      <span className="font-bold">Why blocked: </span>
                      {inc.whyBlocked}
                    </div>
                    <div className="text-[var(--color-muted)]">
                      <span className="font-bold text-[var(--color-ink-2)]">Corrective action: </span>
                      {inc.howToResolve}
                    </div>

                    {inc.resolutionStatus === "OPEN" && !canResolve ? (
                      <div className="pt-2 text-[11px] text-[var(--color-muted)]">
                        Open. An operator at an organisation handling this sample resolves it.
                      </div>
                    ) : inc.resolutionStatus === "OPEN" ? (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <label htmlFor={`res-${inc.id}`} className="sr-only">
                          Resolution notes (required)
                        </label>
                        <input
                          id={`res-${inc.id}`}
                          type="text"
                          required
                          minLength={4}
                          aria-describedby={`res-hint-${inc.id}`}
                          placeholder="What did you check? (required, audit logged)"
                          value={notesById[inc.id] ?? ""}
                          onChange={(e) =>
                            setNotesById((p) => ({ ...p, [inc.id]: e.target.value }))
                          }
                          className={`${INPUT_CLASS} min-w-[240px] flex-1`}
                        />
                        <Button
                          type="button"
                          disabled={(notesById[inc.id]?.trim().length ?? 0) < 4}
                          onClick={() =>
                            void resolveIncident(
                              inc.id,
                              "RESOLVED",
                              inc.errorType === "BROKEN_SEAL"
                            )
                          }
                        >
                          Resolve incident
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={(notesById[inc.id]?.trim().length ?? 0) < 4}
                          onClick={() => void resolveIncident(inc.id, "DISMISSED")}
                        >
                          Dismiss
                        </Button>
                        <p id={`res-hint-${inc.id}`} className="w-full text-[11px] text-[var(--color-muted)]">
                          Notes are required and are stored with your name in the audit log.
                        </p>
                      </div>
                    ) : (
                      <div className="border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-3 py-1.5 text-[11px] text-[var(--color-ink-2)]">
                        Resolved by {inc.resolvedBy?.name ?? "System"}: {inc.resolutionNotes}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}

/** Counts by rule and by resolution state, derived from the full incident list. */
function IncidentCharts({ incidents }: { incidents: IncidentRow[] }) {
  const tally = (key: (i: IncidentRow) => string) => {
    const m = new Map<string, number>();
    for (const i of incidents) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
    return m;
  };
  const byRule = Array.from(tally((i) => i.errorType))
    .map(([k, v]) => ({ key: k, label: humanize(k), value: v }))
    .sort((a, b) => b.value - a.value);
  const statusCounts = tally((i) => i.resolutionStatus);
  const byStatus = ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"].map((k) => ({
    key: k,
    label: humanize(k),
    value: statusCounts.get(k) ?? 0,
  }));
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
      <ChartFigure
        className="lg:col-span-8"
        title="Incidents by rule"
        subtitle="Which safeguards have fired, across every incident you can see"
        summary={`${incidents.length} incidents. ${byRule.map((r) => `${r.label} ${r.value}`).join(", ")}.`}
        table={{ columns: ["Rule", "Incidents"], rows: byRule.map((r) => [r.label, r.value]) }}
      >
        <BarList data={byRule} />
      </ChartFigure>
      <ChartFigure
        className="lg:col-span-4"
        title="Resolution status"
        summary={byStatus.map((r) => `${r.label} ${r.value}`).join(", ") + "."}
        table={{ columns: ["Status", "Incidents"], rows: byStatus.map((r) => [r.label, r.value]) }}
      >
        <BarList data={byStatus} />
      </ChartFigure>
    </div>
  );
}
