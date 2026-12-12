"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import {
  Button,
  Panel,
  PanelHeader,
  SkeletonRows,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { ChartFigure, humanize } from "@/components/charts/chart-figure";
import { BarList } from "@/components/charts/bar-list";
import { LineChart } from "@/components/charts/line-chart";
import { RULE_ICON, SEVERITY_ICON, CONCEPT_ICON } from "@/components/ui/icons";
import { LIFECYCLE_STAGES } from "@/lib/custody/lifecycle";
import {
  RegisterSampleDialog,
  useCanRegisterSample,
} from "@/components/samples/register-sample-dialog";

/** A supporting count. Deliberately quieter than the hero figure. */
function StatCell({
  href,
  label,
  value,
}: {
  href: string;
  label: string;
  value: number;
}) {
  return (
    <Link
      href={href}
      className="wayfind-btn flex flex-col justify-between border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] p-3.5 hover:bg-[var(--color-paper-2)]"
    >
      <span className="text-[11px] leading-tight text-[var(--color-muted)]">
        {label}
      </span>
      <AnimatedNumber
        value={value}
        className="wayfind-figure mt-3 block text-2xl font-extrabold leading-none text-[var(--color-ink)]"
      />
    </Link>
  );
}

interface DashboardData {
  metrics: {
    totalSamples: number;
    pendingTransfers: number;
    /** "tasks": only handovers this person can act on; "all": admin or verifier. */
    transferView?: "all" | "tasks";
    openIncidents: number;
    verifiedCredentials: number;
    outboxPending: number;
  };
  stageBreakdown: Array<{ stage: string; count: number }>;
  activity: { days: string[]; events: number[]; registrations: number[] };
  incidentsByRule: Array<{ key: string; count: number }>;
  incidentsBySeverity: Array<{ key: string; count: number }>;
  transfersByStatus: Array<{ key: string; count: number }>;
  recentIncidents: Array<{
    id: string;
    errorType: string;
    severity: string;
    whatWentWrong: string;
    resolutionStatus: string;
    detectedAt: string;
    sample?: { sampleCode: string } | null;
  }>;
  recentSamples: Array<{
    id: string;
    sampleCode: string;
    category: string;
    currentStage: string;
    verificationStatus: string;
    sealIntact: boolean;
    currentOrg?: { code: string; name: string } | null;
    sampleType?: { name: string } | null;
  }>;
  sethuHealth: {
    status: string;
    requestsLastMinute: number;
    apiKeyConfigured: boolean;
    lastError: string | null;
  };
}

export default function DashboardPage() {
  const router = useRouter();
  const canRegister = useCanRegisterSample();
  const [registerOpen, setRegisterOpen] = useState(false);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then(async (r) => {
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          throw new Error(friendlyError(r.status, j.error, `HTTP ${r.status}`));
        }
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Organisation operations dashboard"
      subtitle="Live database metrics from Neon PostgreSQL and Sethu ledger diagnostics"
    >
      {error && (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--tone-warning-bg)",
            borderColor: "var(--tone-warning-border)",
            color: "var(--tone-warning-fg)",
          }}
          className="mb-4 border-2 px-4 py-3 text-xs"
        >
          {error}{" "}
          <Link href="/login" className="font-bold underline">
            Sign in to view operational metrics
          </Link>
        </div>
      )}

      {loading && !data && !error && (
        <Panel>
          <SkeletonRows rows={5} />
        </Panel>
      )}

      {data && (
        <div className="flex flex-col gap-3">
          {/* Row 1 — fixed height. The hero figure and the supporting counts. */}
          <section className="grid grid-cols-1 gap-3 lg:grid-cols-12 [&>*]:min-w-0">
            <Link
              href="/incidents"
              className="wayfind-btn group relative flex flex-col justify-between border-2 border-[var(--color-ink-rule)] bg-[var(--color-plate-bg)] p-4 text-[var(--color-plate-fg)] lg:col-span-5"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs font-medium opacity-80">
                  Open error incidents
                </span>
                <StatusBadge
                  label={
                    data.metrics.openIncidents > 0 ? "NEEDS REVIEW" : "CLEAR"
                  }
                  tone={data.metrics.openIncidents > 0 ? "danger" : "success"}
                  mono
                />
              </div>
              <div className="mt-3 flex items-end gap-3">
                <AnimatedNumber
                  value={data.metrics.openIncidents}
                  className="wayfind-figure text-5xl font-extrabold leading-none"
                />
                <span className="pb-1 text-xs opacity-75">
                  blocked mistakes awaiting resolution
                </span>
              </div>
              <span className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-accent)]">
                Open the Incident Centre
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>

            <div className="grid grid-cols-2 gap-3 lg:col-span-7 lg:grid-cols-4">
              <StatCell
                href="/samples"
                label="Registered samples"
                value={data.metrics.totalSamples}
              />
              <StatCell
                href="/transfers?tab=receive"
                label={data.metrics.transferView === "tasks" ? "Handovers for you" : "Pending handovers"}
                value={data.metrics.pendingTransfers}
              />
              <StatCell
                href="/credentials"
                label="Active Sethu VCs"
                value={data.metrics.verifiedCredentials}
              />
              <StatCell
                href="/credentials"
                label="Outbox queue"
                value={data.metrics.outboxPending}
              />
            </div>
          </section>

          <DashboardCharts data={data} />

          {/* Recent records; each panel scrolls on its own. */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 [&>*]:min-w-0">
            <Panel className="flex max-h-[460px] min-h-0 flex-col lg:col-span-7">
              <PanelHeader
                title="Recent Digital Evidence Twins"
                subtitle="Latest samples across authorised organisations"
                action={
                  canRegister ? (
                    <Button type="button" onClick={() => setRegisterOpen(true)}>
                      Register sample
                    </Button>
                  ) : undefined
                }
              />
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] text-[11px] font-medium text-[var(--color-muted)]">
                    <tr>
                      <th className="px-4 py-2">Sample ID</th>
                      <th className="px-4 py-2">Type</th>
                      <th className="px-4 py-2">Stage</th>
                      <th className="px-4 py-2">Custodian</th>
                      <th className="px-4 py-2">Trust</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-rule)]">
                    {data.recentSamples.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-[var(--color-muted)]">
                          No samples recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.recentSamples.map((s) => (
                        <tr key={s.id} className="hover:bg-[var(--color-paper-2)]">
                          <td className="px-4 py-2.5 font-bold text-[var(--color-accent)]">
                            <Link href={`/samples/${encodeURIComponent(s.sampleCode)}`} className="hover:underline">
                              {s.sampleCode}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5 text-[var(--color-ink-2)]">
                            {s.sampleType?.name ?? s.category}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge label={s.currentStage} tone={toneForStatus(s.currentStage)} mono />
                          </td>
                          <td className="px-4 py-2.5 text-[var(--color-ink-2)]">
                            {s.currentOrg?.code ?? "Unassigned"}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge label={s.verificationStatus} tone={toneForStatus(s.verificationStatus)} mono />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel className="flex max-h-[460px] min-h-0 flex-col lg:col-span-5">
              <PanelHeader
                title="Error prevention activity"
                subtitle="Latest blocked operational mistakes"
                action={
                  <Link href="/incidents" className="text-xs font-bold text-[var(--color-accent)] hover:underline">
                    View all
                  </Link>
                }
              />
              <div className="min-h-0 flex-1 divide-y divide-[var(--color-rule)] overflow-y-auto">
                {data.recentIncidents.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[var(--color-muted)]">
                    No incidents recorded.
                  </div>
                ) : (
                  data.recentIncidents.map((inc) => {
                    const RuleIcon = RULE_ICON[inc.errorType] ?? CONCEPT_ICON.alert;
                    const SevIcon = SEVERITY_ICON[inc.severity] ?? CONCEPT_ICON.alert;
                    return (
                      <div key={inc.id} className="space-y-1 px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold text-[var(--color-ink)]">
                            <RuleIcon
                              className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                              aria-hidden="true"
                            />
                            <span className="truncate">{inc.errorType}</span>
                          </span>
                          <StatusBadge label={inc.resolutionStatus} tone={toneForStatus(inc.resolutionStatus)} mono />
                        </div>
                        <p className="text-xs text-[var(--color-ink-2)]">{inc.whatWentWrong}</p>
                        <div className="flex items-center gap-3 text-[11px] text-[var(--color-muted)]">
                          <span>Sample: {inc.sample?.sampleCode ?? "N/A"}</span>
                          <span className="inline-flex items-center gap-1">
                            <SevIcon className="h-3 w-3" aria-hidden="true" />
                            {inc.severity}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Panel>
          </div>

        </div>
      )}
      <RegisterSampleDialog
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onRegistered={(sample) => {
          setRegisterOpen(false);
          router.push(`/samples/${encodeURIComponent(sample.sampleCode)}`);
        }}
      />
    </AppShell>
  );
}

const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
const TRANSFER_ORDER = ["PENDING", "ACCEPTED", "REJECTED", "DISPUTED", "EXPIRED"];

function countFor(list: Array<{ key: string; count: number }>, key: string) {
  return list.find((x) => x.key === key)?.count ?? 0;
}

function shortDay(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
}

/** The chart band: activity trend, stage distribution, incidents and transfers. */
function DashboardCharts({ data }: { data: DashboardData }) {
  const stages = LIFECYCLE_STAGES.map((stage) => ({
    key: stage,
    label: humanize(stage),
    value: data.stageBreakdown.find((b) => b.stage === stage)?.count ?? 0,
  }));
  const busiest = stages.reduce((a, b) => (b.value > a.value ? b : a), stages[0]);

  const days = data.activity.days.map(shortDay);
  const totalEvents = data.activity.events.reduce((a, b) => a + b, 0);
  const totalRegs = data.activity.registrations.reduce((a, b) => a + b, 0);
  const peakIdx = data.activity.events.indexOf(Math.max(...data.activity.events));

  const rules = data.incidentsByRule
    .map((r) => ({ key: r.key, label: humanize(r.key), value: r.count, href: "/incidents" }))
    .sort((a, b) => b.value - a.value);
  const totalIncidents = rules.reduce((a, b) => a + b.value, 0);
  const severities = SEVERITY_ORDER.map((k) => ({
    key: k,
    label: humanize(k),
    value: countFor(data.incidentsBySeverity, k),
  }));
  const transfers = TRANSFER_ORDER.map((k) => ({
    key: k,
    label: humanize(k),
    value: countFor(data.transfersByStatus, k),
    href: k === "PENDING" ? "/transfers?tab=receive" : undefined,
  }));
  const totalTransfers = transfers.reduce((a, b) => a + b.value, 0);

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 [&>*]:min-w-0">
      <ChartFigure
        className="lg:col-span-7"
        title="Custody activity, last 14 days"
        subtitle="Custody events recorded and samples registered per day (UTC)"
        summary={`Over the last 14 days, ${totalEvents} custody events were recorded and ${totalRegs} samples were registered.${totalEvents > 0 ? ` The busiest day was ${days[peakIdx]} with ${data.activity.events[peakIdx]} events.` : ""}`}
        empty={totalEvents === 0 && totalRegs === 0}
        emptyText="No custody activity in the last 14 days."
        table={{
          columns: ["Day", "Custody events", "Registrations"],
          rows: days.map((d, i) => [d, data.activity.events[i], data.activity.registrations[i]]),
        }}
      >
        <LineChart
          labels={days}
          height={250}
          integer
          ariaLabel="Custody events and registrations per day"
          series={[
            { key: "events", label: "Custody events", color: "var(--chart-1)", values: data.activity.events },
            { key: "regs", label: "Registrations", color: "var(--chart-2)", values: data.activity.registrations },
          ]}
        />
      </ChartFigure>

      <ChartFigure
        className="lg:col-span-5"
        title="Samples by lifecycle stage"
        subtitle="Current stage of every sample you can see"
        summary={`${data.metrics.totalSamples} samples in scope.${busiest && busiest.value > 0 ? ` Most are at ${busiest.label} (${busiest.value}).` : ""} ${stages.filter((s) => s.value > 0).map((s) => `${s.label} ${s.value}`).join(", ")}.`}
        empty={data.metrics.totalSamples === 0}
        emptyText="No samples registered yet."
        table={{ columns: ["Stage", "Samples"], rows: stages.map((s) => [s.label, s.value]) }}
      >
        <BarList data={stages} />
      </ChartFigure>

      <ChartFigure
        className="lg:col-span-5"
        title="Incidents by rule"
        subtitle="All recorded incidents, open and resolved"
        summary={`${totalIncidents} incidents recorded. ${rules.map((r) => `${r.label} ${r.value}`).join(", ")}.`}
        empty={totalIncidents === 0}
        emptyText="No incidents recorded. Every rule has passed so far."
        table={{ columns: ["Rule", "Incidents"], rows: rules.map((r) => [r.label, r.value]) }}
      >
        <BarList data={rules} />
      </ChartFigure>

      <ChartFigure
        className="lg:col-span-3"
        title="Incidents by severity"
        summary={severities.map((s) => `${s.label} ${s.value}`).join(", ") + "."}
        empty={totalIncidents === 0}
        emptyText="No incidents recorded."
        table={{ columns: ["Severity", "Incidents"], rows: severities.map((s) => [s.label, s.value]) }}
      >
        <BarList data={severities} />
      </ChartFigure>

      <ChartFigure
        className="lg:col-span-4"
        title={data.metrics.transferView === "tasks" ? "Handovers waiting for you" : "Transfer outcomes"}
        subtitle={data.metrics.transferView === "tasks" ? "Handovers you can act on now" : "Every handover, by status"}
        summary={`${totalTransfers} transfers. ${transfers.map((t) => `${t.label} ${t.value}`).join(", ")}.`}
        empty={totalTransfers === 0}
        emptyText={data.metrics.transferView === "tasks" ? "Nothing is waiting for you." : "No transfers yet."}
        table={{ columns: ["Status", "Transfers"], rows: transfers.map((t) => [t.label, t.value]) }}
      >
        <BarList data={transfers} />
      </ChartFigure>
    </div>
  );
}
