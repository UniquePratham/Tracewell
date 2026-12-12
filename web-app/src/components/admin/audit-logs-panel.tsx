"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import {
  Panel,
  PanelHeader,
  SkeletonRows,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";

interface AuditRow {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: string;
  createdAt: string;
  actorUser?: { name: string; role: string } | null;
  organisation?: { code: string } | null;
}

export function AuditLogsPanel() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/audit-logs")
      .then(async (r) => {
        if (!r.ok) throw new Error(friendlyError(r.status, (await r.json().catch(() => ({}))).error));
        return r.json();
      })
      .then((d) => setLogs(d.logs ?? []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <Panel>
        <PanelHeader title={`Recent audit events (${logs.length})`} />
        {error && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--tone-warning-bg)",
              borderColor: "var(--tone-warning-border)",
              color: "var(--tone-warning-fg)",
            }}
            className="m-4 border-2 p-3 text-xs"
          >
            {error}
          </div>
        )}
        {loading ? (
          <SkeletonRows rows={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] text-[11px] font-medium text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-2">Timestamp</th>
                  <th className="px-4 py-2">Action</th>
                  <th className="px-4 py-2">Actor</th>
                  <th className="px-4 py-2">Resource</th>
                  <th className="px-4 py-2">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-rule)]">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[var(--color-paper-2)]">
                    <td className="px-4 py-2 text-[11px] text-[var(--color-muted)]">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 font-bold">{l.action}</td>
                    <td className="px-4 py-2">
                      {l.actorUser?.name ?? "Public"} ({l.organisation?.code ?? "—"})
                    </td>
                    <td className="px-4 py-2 text-[11px]">
                      {l.resourceType}:{l.resourceId.slice(0, 12)}
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge
                        label={l.outcome}
                        tone={toneForStatus(l.outcome === "SUCCESS" ? "OK" : "FAILED")}
                        mono
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
