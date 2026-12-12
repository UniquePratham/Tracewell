"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { Panel, PanelHeader, StatusBadge } from "@/components/ui/primitives";

interface SampleTypeRow {
  id: string;
  code: string;
  category: string;
  name: string;
  description: string;
  minTempC: number | null;
  maxTempC: number | null;
  maxTransitHours: number | null;
  mandatoryEvidenceByStage: Record<string, string[]>;
}

export default function SettingsTemplatesPage() {
  const [types, setTypes] = useState<SampleTypeRow[]>([]);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    fetch("/api/sample-types")
      .then((r) => (r.ok ? r.json() : { sampleTypes: [] }))
      .then((d) => setTypes(d.sampleTypes ?? []))
      .catch(() => null);

    fetch("/api/sethu/health?live=1")
      .then((r) => (r.ok ? r.json() : null))
      .then(setHealth)
      .catch(() => null);
  }, []);

  return (
    <AppShell
      title="Settings and workflow templates"
      subtitle="Configurable multi-industry sample rules, thermal thresholds, mandatory evidence, and Sethu health"
    >
      <div className="space-y-4">
        <Panel>
          <PanelHeader title="Live Sethu integration diagnostics" />
          <pre className="wayfind-plate overflow-x-auto p-4 text-[11px]">
            {JSON.stringify(health, null, 2)}
          </pre>
        </Panel>

        <Panel>
          <PanelHeader title={`Configured sample templates (${types.length})`} />
          <div className="divide-y divide-[var(--color-rule)]">
            {types.map((t) => (
              <div key={t.id} className="space-y-1 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[var(--color-ink)]">
                    <span>{t.code}</span> — {t.name}
                  </div>
                  <StatusBadge label={t.category} tone="info" mono />
                </div>
                <div className="text-[var(--color-ink-2)]">{t.description}</div>
                <div className="flex flex-wrap gap-3 text-[11px] text-[var(--color-muted)]">
                  <span>
                    Temp: {t.minTempC ?? "-"}°C to {t.maxTempC ?? "-"}°C
                  </span>
                  <span>Max transit: {t.maxTransitHours ?? "-"}h</span>
                  <span>
                    Mandatory evidence: {JSON.stringify(t.mandatoryEvidenceByStage)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
