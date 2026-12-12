"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import type { UserRole } from "@prisma/client";
import { QrScannerPanel } from "@/components/qr/qr-scanner-panel";
import { loadSession } from "@/components/app-shell";
import { hasPermission } from "@/lib/rbac";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";

interface TransferItem {
  id: string;
  transferRef: string;
  status: string;
  expectedSampleCode: string;
  expectedSealId: string | null;
  sethuTransferStatus: string;
  sample: { id: string; sampleCode: string; currentStage: string };
  fromOrg: { code: string; name: string };
  toOrg: { code: string; name: string };
  acknowledgements: Array<{
    id: string;
    partyRole: string;
    decision: string;
    acknowledgedAt: string;
    actor: { name: string; role: string };
  }>;
}

export function ReceiveHandoverPanel() {
  const [role, setRole] = useState<UserRole | null>(null);
  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [scannedSampleCode, setScannedSampleCode] = useState("");
  const [scannedSealId, setScannedSealId] = useState("");
  const [sealIntact, setSealIntact] = useState(true);
  const [remarks, setRemarks] = useState("");
  const [feedback, setFeedback] = useState<{
    tone: "ok" | "err";
    title: string;
    detail?: string;
    resolution?: string;
  } | null>(null);

  async function loadTransfers() {
    const res = await fetch("/api/transfers");
    if (res.ok) {
      const d = await res.json();
      const list = (d.transfers ?? []) as TransferItem[];
      setTransfers(list);
      // The server only returns handovers this person can act on. When the
      // one that was selected is done, move on to the next one.
      const firstPending = list.find((t) => t.status === "PENDING") ?? list[0];
      setSelectedId((cur) => {
        if (cur && list.some((t) => t.id === cur)) return cur;
        setScannedSampleCode(firstPending?.expectedSampleCode ?? "");
        setScannedSealId(firstPending?.expectedSealId ?? "");
        return firstPending?.id ?? "";
      });
    }
  }

  useEffect(() => {
    void loadSession().then((sess) => setRole((sess?.role as UserRole) ?? null));
    void loadTransfers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitDecision(
    decision: "CARRIER_PICKUP" | "ACCEPTED" | "REJECTED" | "DISPUTED"
  ) {
    if (!selectedId) return;
    setFeedback(null);

    const res = await fetch(
      `/api/transfers/${encodeURIComponent(selectedId)}/acknowledge`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          scannedSampleCode,
          scannedSealId: scannedSealId || undefined,
          sealIntact,
          remarks,
        }),
      }
    );
    const d = await res.json();
    if (!res.ok) {
      setFeedback({
        tone: "err",
        title: friendlyError(res.status, d.error, "Handover blocked by Error Prevention Engine"),
        detail: d.rule?.whyBlocked,
        resolution: d.rule?.howToResolve,
      });
    } else {
      setFeedback({
        tone: "ok",
        title: `Transfer ${d.transfer.transferRef} updated: ${decision}`,
      });
    }
    await loadTransfers();
  }

  const activeTransfer = transfers.find((t) => t.id === selectedId);
  const canPickup = !!role && hasPermission(role, "transfer:pickup");
  const canReceive = !!role && hasPermission(role, "transfer:receive");
  const pickedUp = !!activeTransfer?.acknowledgements.some((a) => a.decision === "CARRIER_PICKUP");
  const showPickup = canPickup && !pickedUp && activeTransfer?.status === "PENDING";
  const showReceive = canReceive && activeTransfer?.status === "PENDING";

  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="min-w-0 lg:col-span-5">
          <PanelHeader
            title="Handovers waiting for you"
            subtitle="Only handovers your role and organisation can act on now"
          />
          <div className="divide-y divide-[var(--color-rule)]">
            {transfers.length === 0 ? (
              <div className="p-4 text-xs text-[var(--color-muted)]">
                Nothing is waiting for you. A handover appears here when it is ready
                for you to pick up or receive.
              </div>
            ) : (
              transfers.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id);
                    setScannedSampleCode(t.expectedSampleCode);
                    setScannedSealId(t.expectedSealId ?? "");
                  }}
                  className="block w-full px-4 py-3 text-left text-xs transition-colors"
                  style={{
                    backgroundColor:
                      selectedId === t.id ? "var(--tone-info-bg)" : "transparent",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-bold text-[var(--color-ink)]">
                      {t.transferRef} ({t.sample.sampleCode})
                    </span>
                    <StatusBadge
                      label={t.status}
                      tone={toneForStatus(t.status)}
                      mono
                    />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-[11px] text-[var(--color-muted)]">
                    <span>
                      {t.fromOrg.code} to {t.toOrg.code}
                    </span>
                    <span>
                      {t.acknowledgements.some((a) => a.decision === "CARRIER_PICKUP")
                        ? "Picked up, awaiting receipt"
                        : "Awaiting courier pickup"}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </Panel>

        <Panel className="min-w-0 lg:col-span-7">
          <PanelHeader
            title={
              activeTransfer
                ? `Verify handover: ${activeTransfer.transferRef}`
                : "Select a transfer"
            }
            subtitle="Scan incoming physical sample to verify Sample ID and tamper seal before accepting"
          />
          <div className="space-y-4 p-4">
            {feedback && (
              <div
                role="alert"
                style={{
                  backgroundColor:
                    feedback.tone === "err"
                      ? "var(--tone-danger-bg)"
                      : "var(--tone-success-bg)",
                  borderColor:
                    feedback.tone === "err"
                      ? "var(--tone-danger-border)"
                      : "var(--tone-success-border)",
                  color:
                    feedback.tone === "err"
                      ? "var(--tone-danger-fg)"
                      : "var(--tone-success-fg)",
                }}
                className="space-y-1 border-2 p-3 text-xs"
              >
                <div className="font-bold">{feedback.title}</div>
                {feedback.detail && <div>Why blocked: {feedback.detail}</div>}
                {feedback.resolution && (
                  <div>Resolution: {feedback.resolution}</div>
                )}
              </div>
            )}

            <QrScannerPanel
              placeholder="Scan incoming Sample QR or type e.g. TW-002 to test mismatch block"
              onDetected={(val) => {
                setScannedSampleCode(val);
              }}
            />

            {activeTransfer && (
              <div className="space-y-3 border-t-2 border-[var(--color-rule)] pt-3 text-xs">
                <div className="grid gap-2 border-2 border-[var(--color-rule)] bg-[var(--color-paper-2)] p-3 sm:grid-cols-2">
                  <div>
                    <span className="text-[var(--color-muted)]">Expected sample: </span>
                    <span className="font-bold">{activeTransfer.expectedSampleCode}</span>
                  </div>
                  <div>
                    <span className="text-[var(--color-muted)]">Expected seal: </span>
                    <span className="font-bold">{activeTransfer.expectedSealId ?? "NONE"}</span>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ack-sample-code" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                      Scanned sample code
                    </label>
                    <input
                      id="ack-sample-code"
                      type="text"
                      value={scannedSampleCode}
                      onChange={(e) => setScannedSampleCode(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="ack-seal-id" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                      Observed seal ID
                    </label>
                    <input
                      id="ack-seal-id"
                      type="text"
                      value={scannedSealId}
                      onChange={(e) => setScannedSealId(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[var(--color-ink-2)]">
                  <input
                    type="checkbox"
                    checked={sealIntact}
                    onChange={(e) => setSealIntact(e.target.checked)}
                  />
                  Physical tamper-evident seal is intact and undamaged
                </label>

                <div>
                  <label htmlFor="ack-remarks" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                    Remarks (optional)
                  </label>
                  <input
                    id="ack-remarks"
                    type="text"
                    placeholder="Remarks (optional)"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {showPickup && (
                    <Button
                      type="button"
                      onClick={() => void submitDecision("CARRIER_PICKUP")}
                    >
                      Confirm pickup (in transit)
                    </Button>
                  )}
                  {showReceive && (
                    <>
                      <Button
                        type="button"
                        onClick={() => void submitDecision("ACCEPTED")}
                      >
                        Accept custody
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => void submitDecision("REJECTED")}
                      >
                        Reject
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => void submitDecision("DISPUTED")}
                      >
                        Dispute
                      </Button>
                    </>
                  )}
                  {!showPickup && !showReceive && (
                    <p className="text-[11px] text-[var(--color-muted)]">
                      Nothing for you to do on this handover right now.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
