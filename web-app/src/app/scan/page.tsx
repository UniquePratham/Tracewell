"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { QrScannerPanel } from "@/components/qr/qr-scanner-panel";
import { Panel, PanelHeader, StatusBadge } from "@/components/ui/primitives";

export default function QrScannerPage() {
  const [resolved, setResolved] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleResolve(code: string) {
    setError(null);
    setResolved(null);
    const res = await fetch(`/api/qr/resolve?code=${encodeURIComponent(code)}`);
    const d = await res.json();
    if (!res.ok) {
      setError(friendlyError(res.status, d.error, "QR code could not be resolved"));
      return;
    }
    setResolved(d);
  }

  return (
    <AppShell
      title="QR code scanner"
      subtitle="Resolve opaque TRACEWELL sample or transfer QR tokens securely"
    >
      <div className="mx-auto max-w-2xl space-y-4">
        <Panel>
          <PanelHeader title="Scan or enter QR token" />
          <div className="p-4">
            <QrScannerPanel onDetected={handleResolve} />
          </div>
        </Panel>

        {error && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--tone-danger-bg)",
              borderColor: "var(--tone-danger-border)",
              color: "var(--tone-danger-fg)",
            }}
            className="border-2 p-3 text-xs"
          >
            {error}
          </div>
        )}

        {resolved && (
          <Panel>
            <PanelHeader
              title={`Resolved ${String(resolved.kind)}`}
              action={
                <StatusBadge
                  label={String(resolved.kind)}
                  tone="info"
                  mono
                />
              }
            />
            <div className="space-y-3 p-4 text-xs">
              <pre className="wayfind-plate overflow-x-auto p-3 text-[11px]">
                {JSON.stringify(resolved, null, 2)}
              </pre>
              {resolved.kind === "SAMPLE" &&
                (resolved.sample as { sampleCode?: string })?.sampleCode && (
                  <Link
                    href={`/samples/${encodeURIComponent((resolved.sample as { sampleCode: string }).sampleCode)}`}
                    className="inline-block font-bold text-[var(--color-accent)] hover:underline"
                  >
                    Open Digital Evidence Twin
                  </Link>
                )}
            </div>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
