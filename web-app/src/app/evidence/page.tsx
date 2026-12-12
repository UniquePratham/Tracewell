"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import {
  Panel,
  PanelHeader,
  SkeletonRows,
  StatusBadge,
} from "@/components/ui/primitives";

interface EvidenceItem {
  id: string;
  evidenceType: string;
  title: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  sethuMediaHash: string;
  storageDriver: string;
  isSimulated: boolean;
  createdAt: string;
  sample: { sampleCode: string };
  organisation: { code: string };
}

interface SensorItem {
  id: string;
  temperatureC: number;
  withinThreshold: boolean;
  isSimulated: boolean;
  location: string | null;
  recordedAt: string;
  sample: { sampleCode: string };
}

export default function EvidenceViewerPage() {
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);
  const [sensors, setSensors] = useState<SensorItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/evidence")
      .then((r) => (r.ok ? r.json() : { evidence: [], sensorReadings: [] }))
      .then((d) => {
        setEvidence(d.evidence ?? []);
        setSensors(d.sensorReadings ?? []);
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Evidence and telemetry vault"
      subtitle="Encrypted Vultr Object Storage artifacts with SHA-256 verification and labelled simulated telemetry"
    >
      <div className="space-y-4">
        <Panel>
          <PanelHeader title={`Encrypted evidence artifacts (${evidence.length})`} />
          {loading ? (
            <SkeletonRows rows={4} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] text-[11px] font-medium text-[var(--color-muted)]">
                  <tr>
                    <th className="px-4 py-2">Sample</th>
                    <th className="px-4 py-2">Title and type</th>
                    <th className="px-4 py-2">Org</th>
                    <th className="px-4 py-2">Storage</th>
                    <th className="px-4 py-2">SHA-256 digest</th>
                    <th className="px-4 py-2">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-rule)]">
                  {evidence.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[var(--color-paper-2)]">
                      <td className="px-4 py-2.5 font-bold text-[var(--color-accent)]">
                        <Link href={`/samples/${encodeURIComponent(ev.sample.sampleCode)}`}>
                          {ev.sample.sampleCode}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-bold text-[var(--color-ink)]">{ev.title}</div>
                        <div className="text-[11px] text-[var(--color-muted)]">
                          {ev.evidenceType} ({ev.byteSize} bytes)
                        </div>
                      </td>
                      <td className="px-4 py-2.5">{ev.organisation.code}</td>
                      <td className="px-4 py-2.5 uppercase">{ev.storageDriver}</td>
                      <td className="px-4 py-2.5 text-[11px] text-[var(--color-muted)]">
                        {ev.sha256.slice(0, 20)}...
                      </td>
                      <td className="px-4 py-2.5">
                        <a
                          href={`/api/evidence/${ev.id}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="wayfind-btn inline-block border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2.5 py-1 text-[11px] font-bold hover:bg-[var(--color-paper-2)]"
                        >
                          Decrypt and verify
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel>
          <PanelHeader
            title={`Storage sensor telemetry (${sensors.length})`}
            subtitle="Simulated sensor readings are explicitly badged SIMULATED"
          />
          <div className="divide-y divide-[var(--color-rule)]">
            {sensors.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{r.sample.sampleCode}</span>
                  <span className="tabular-nums">{r.temperatureC}°C</span>
                  <StatusBadge
                    label={r.withinThreshold ? "IN_RANGE" : "EXCURSION"}
                    tone={r.withinThreshold ? "success" : "danger"}
                    mono
                  />
                  {r.isSimulated && <StatusBadge label="SIMULATED" tone="warning" mono />}
                </div>
                <span className="text-[11px] text-[var(--color-muted)]">
                  {r.location ?? "Unrecorded"} ({new Date(r.recordedAt).toLocaleString()})
                </span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
