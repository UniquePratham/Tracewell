"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Panel, PanelHeader, SkeletonRows, StatusBadge, toneForStatus } from "@/components/ui/primitives";
import { friendlyError } from "@/lib/friendly-error";

interface Ack {
  partyRole: string;
  decision: string;
  acknowledgedAt: string;
  actorOrgId: string;
  actor: { name: string };
  actorOrg: { code: string };
}
interface Handover {
  id: string;
  transferRef: string;
  status: string;
  createdAt: string;
  sample: { sampleCode: string; currentStage: string };
  fromOrg: { code: string; name: string };
  toOrg: { code: string; name: string };
  acknowledgements: Ack[];
}
interface Step {
  id: string;
  eventType: string;
  lifecycleStage: string;
  timestamp: string;
  sample: { sampleCode: string };
  actorUser: { name: string; role: string } | null;
}

const when = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "-";

const PART: Record<string, string> = {
  INITIATED: "Sent",
  CARRIER_PICKUP: "Picked up",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  DISPUTED: "Disputed",
};

/**
 * Read-only record of the work this person's organisation did. No buttons:
 * tasks live in the other tab, and only for whoever can act on them now.
 */
export function HistoryPanel() {
  const [data, setData] = useState<{ scope: string; organisationId: string; handovers: Handover[]; steps: Step[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/history", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(friendlyError(res.status, d.error, "We couldn't load your history."));
      else setData(d);
    })();
  }, []);

  if (error) {
    return (
      <Panel>
        <p role="alert" className="p-4 text-xs font-bold text-[var(--tone-danger-fg)]">{error}</p>
      </Panel>
    );
  }
  if (!data) return <Panel><SkeletonRows rows={4} /></Panel>;

  const mine = (t: Handover) =>
    data.scope === "all" ? t.acknowledgements : t.acknowledgements.filter((a) => a.actorOrgId === data.organisationId);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Panel className="min-w-0 lg:col-span-7">
        <PanelHeader
          title={`Handovers (${data.handovers.length})`}
          subtitle={data.scope === "all" ? "Every handover, read only" : "Handovers your organisation sent, carried or received. Read only."}
        />
        {data.handovers.length === 0 ? (
          <p className="p-4 text-xs text-[var(--color-muted)]">No handovers yet. Ones your organisation takes part in appear here.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-rule)]" aria-label="Handover history">
            {data.handovers.map((t) => {
              const pickup = t.acknowledgements.find((a) => a.decision === "CARRIER_PICKUP");
              const delivery = t.acknowledgements.find((a) => ["ACCEPTED", "REJECTED", "DISPUTED"].includes(a.decision));
              return (
                <li key={t.id} className="space-y-1.5 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-bold text-[var(--color-ink)]">
                      {t.transferRef} ·{" "}
                      <Link href={`/samples/${encodeURIComponent(t.sample.sampleCode)}/timeline`} className="hover:underline">
                        {t.sample.sampleCode}
                      </Link>
                    </span>
                    <StatusBadge label={t.status} tone={toneForStatus(t.status)} mono />
                  </div>
                  <div className="text-[11px] text-[var(--color-muted)]">
                    {t.fromOrg.code} to {t.toOrg.code} · sent {when(t.createdAt)} · picked up {when(pickup?.acknowledgedAt)} · delivered {when(delivery?.acknowledgedAt)}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {mine(t).map((a, i) => (
                      <span key={i} className="border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-1.5 py-0.5 text-[10px] text-[var(--color-ink-2)]">
                        {PART[a.decision] ?? a.decision} by {a.actor.name} ({a.actorOrg.code}), {when(a.acknowledgedAt)}
                      </span>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel className="min-w-0 lg:col-span-5">
        <PanelHeader
          title={`Custody steps (${data.steps.length})`}
          subtitle={data.scope === "all" ? "Every recorded step, read only" : "Steps recorded by people in your organisation. Read only."}
        />
        {data.steps.length === 0 ? (
          <p className="p-4 text-xs text-[var(--color-muted)]">No steps recorded yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-rule)]" aria-label="Custody step history">
            {data.steps.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[var(--color-ink)]">
                    {e.eventType.replace(/_/g, " ").toLowerCase()} ·{" "}
                    <Link href={`/samples/${encodeURIComponent(e.sample.sampleCode)}/timeline`} className="hover:underline">
                      {e.sample.sampleCode}
                    </Link>
                  </div>
                  <div className="truncate text-[11px] text-[var(--color-muted)]">{e.actorUser?.name ?? "System"}</div>
                </div>
                <span className="shrink-0 text-[11px] text-[var(--color-muted)]">{when(e.timestamp)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
