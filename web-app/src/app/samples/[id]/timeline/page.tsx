"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  StatusBadge,
} from "@/components/ui/primitives";
import { decodeSampleParam } from "@/lib/sample-code";

interface EventRow {
  id: string;
  sequenceNumber: number;
  eventType: string;
  lifecycleStage: string | null;
  timestamp: string;
  location: string | null;
  previousEventHash: string;
  currentEventHash: string;
  sethuTxRef: string | null;
  correctsEventId: string | null;
  payloadJson: Record<string, unknown>;
  actorUser?: { name: string; role: string } | null;
  fromOrg?: { code: string; name: string } | null;
  toOrg?: { code: string; name: string } | null;
}

export default function SampleTimelinePage() {
  const params = useParams<{ id: string }>();
  const [events, setEvents] = useState<EventRow[]>([]);
  const sampleRef = decodeSampleParam(params.id);
  const [sampleCode, setSampleCode] = useState(sampleRef);
  const [verification, setVerification] = useState<{
    valid: boolean;
    checkedCount: number;
    reason?: string;
  } | null>(null);
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadTimeline() {
    const res = await fetch(
      `/api/samples/${encodeURIComponent(sampleRef)}/events`
    );
    if (res.ok) {
      const d = await res.json();
      setSampleCode(d.sampleCode);
      setEvents(d.events ?? []);
      setVerification(d.chainVerification);
    }
  }

  useEffect(() => {
    void loadTimeline();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleRef]);

  async function handleAppendCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!correctingId || !reason.trim()) return;
    const res = await fetch(
      `/api/samples/${encodeURIComponent(sampleRef)}/correct`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          correctsEventId: correctingId,
          reason,
        }),
      }
    );
    const d = await res.json();
    if (!res.ok) {
      setMsg(friendlyError(res.status, d.error, "Failed to append correction"));
    } else {
      setMsg("Append-only correction event recorded without modifying history.");
      setCorrectingId(null);
      setReason("");
    }
    await loadTimeline();
  }

  return (
    <AppShell
      title={`Chain-of-custody timeline: ${sampleCode}`}
      subtitle="Append-only cryptographic event ledger (historical records are never edited)"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/samples/${encodeURIComponent(sampleCode)}`}
            className="text-xs font-bold text-[var(--color-accent)] hover:underline"
          >
            Back to Digital Evidence Twin
          </Link>
          {verification && (
            <StatusBadge
              label={
                verification.valid
                  ? `HASH CHAIN VERIFIED (${verification.checkedCount} EVENTS)`
                  : `CHAIN BROKEN: ${verification.reason}`
              }
              tone={verification.valid ? "success" : "danger"}
              mono
            />
          )}
        </div>

        {msg && (
          <div
            role="status"
            style={{
              backgroundColor: "var(--tone-info-bg)",
              borderColor: "var(--tone-info-border)",
              color: "var(--tone-info-fg)",
            }}
            className="border-2 px-3 py-2 text-xs"
          >
            {msg}
          </div>
        )}

        {correctingId && (
          <Panel>
            <PanelHeader title="Append correction event (non-destructive)" />
            <form onSubmit={handleAppendCorrection} className="space-y-3 p-4">
              <div className="text-xs text-[var(--color-muted)]">
                Referencing Event ID: {correctingId}
              </div>
              <div>
                <label htmlFor="correction-reason" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                  Correction reason
                </label>
                <input
                  id="correction-reason"
                  type="text"
                  required
                  minLength={5}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain operational correction (original event remains intact)..."
                  className={INPUT_CLASS}
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit">Append correction event</Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setCorrectingId(null)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Panel>
        )}

        <Panel>
          <PanelHeader title="Chronological event ledger" />
          <div className="divide-y divide-[var(--color-rule)]">
            {events.map((evt) => (
              <div key={evt.id} className="space-y-1.5 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[var(--color-ink)]">
                      #{evt.sequenceNumber}
                    </span>
                    <StatusBadge label={evt.eventType} tone="info" mono />
                    {evt.correctsEventId && (
                      <StatusBadge
                        label={`CORRECTS ${evt.correctsEventId.slice(0, 8)}`}
                        tone="warning"
                        mono
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[var(--color-muted)]">
                      {new Date(evt.timestamp).toLocaleString()}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setCorrectingId(evt.id)}
                    >
                      Append correction
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-[var(--color-ink-2)]">
                  <span>
                    Actor: {evt.actorUser?.name ?? "System"} ({evt.actorUser?.role ?? "SYSTEM"})
                  </span>
                  <span>
                    Route: {evt.fromOrg?.code ?? "—"} to {evt.toOrg?.code ?? "—"}
                  </span>
                  {evt.location && <span>Location: {evt.location}</span>}
                </div>
                <div className="grid gap-1 border border-[var(--color-rule)] bg-[var(--color-paper-2)] p-2 text-[10px] text-[var(--color-muted)]">
                  <div>Prev Hash: {evt.previousEventHash}</div>
                  <div>Curr Hash: {evt.currentEventHash}</div>
                  {evt.sethuTxRef && (
                    <div>
                      {evt.eventType === "SETHU_ASSET_QUEUED"
                        ? "Sethu asset ID (queued, not a transaction)"
                        : "Sethu tx hash"}
                      : {evt.sethuTxRef}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
