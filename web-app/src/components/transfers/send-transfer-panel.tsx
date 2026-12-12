"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import { loadSession } from "@/components/app-shell";
import Link from "next/link";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";

interface SampleOption {
  id: string;
  sampleCode: string;
  currentStage: string;
  sealId: string | null;
  currentOrg?: { id: string } | null;
  collectionOrg?: { id: string } | null;
}

/** Stages a sample can be handed over from (matches the handover rule). */
const SENDABLE = ["SEALED", "RECEIVED", "VERIFIED", "TESTED"];

interface OrgOption {
  id: string;
  code: string;
  name: string;
  orgType: string;
  isAuthorised: boolean;
}

export function SendTransferPanel() {
  const [samples, setSamples] = useState<SampleOption[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [sampleId, setSampleId] = useState("");
  const [toOrgId, setToOrgId] = useState("");
  const [notes, setNotes] = useState("Dispatched under cold-chain custody");
  const [result, setResult] = useState<{
    transferRef: string;
    qrPayload: string;
    qrDataUrl: string;
  } | null>(null);
  const [error, setError] = useState<{
    message: string;
    whyBlocked?: string;
    howToResolve?: string;
  } | null>(null);

  useEffect(() => {
    const preselect = new URLSearchParams(window.location.search).get("sampleId");
    Promise.all([
      fetch("/api/samples").then((r) => (r.ok ? r.json() : { samples: [] })),
      fetch("/api/organisations").then((r) =>
        r.ok ? r.json() : { organisations: [] }
      ),
      loadSession(),
    ])
      .then(([sData, oData, sess]) => {
        // Offer only samples this organisation holds and can send now; the
        // server refuses anything else anyway.
        const isAdmin = sess?.role === "PLATFORM_ADMIN";
        const sList = ((sData.samples ?? []) as SampleOption[]).filter(
          (x) =>
            SENDABLE.includes(x.currentStage) &&
            (isAdmin || (x.currentOrg?.id ?? x.collectionOrg?.id) === sess?.organisationId)
        );
        const oList = (oData.organisations ?? []) as OrgOption[];
        setSamples(sList);
        setOrgs(oList);
        if (preselect) setSampleId(preselect);
        else if (sList[0]) setSampleId(sList[0].id);
        const lab = oList.find((o) => o.code === "LAB-B") ?? oList[0];
        if (lab) setToOrgId(lab.id);
      })
      .catch(() => null);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    const res = await fetch("/api/transfers", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-idempotency-key": `trf-${sampleId}-${toOrgId}-${Date.now()}`,
      },
      body: JSON.stringify({ sampleId, toOrgId, notes }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError({
        message: friendlyError(res.status, d.error, "Transfer blocked"),
        whyBlocked: d.rule?.whyBlocked,
        howToResolve: d.rule?.howToResolve,
      });
      return;
    }

    setResult({
      transferRef: d.transfer.transferRef,
      qrPayload: d.qrPayload,
      qrDataUrl: d.qrDataUrl,
    });
  }

  return (
    <>
      <div className="mx-auto max-w-2xl space-y-4">
        <Panel>
          <PanelHeader title="Dispatch sample to receiving organisation" />
          <form onSubmit={handleSubmit} className="space-y-4 p-4">
            {error && (
              <div
                role="alert"
                style={{
                  backgroundColor: "var(--tone-danger-bg)",
                  borderColor: "var(--tone-danger-border)",
                  color: "var(--tone-danger-fg)",
                }}
                className="space-y-1 border-2 p-3 text-xs"
              >
                <div className="font-bold">Transfer blocked: {error.message}</div>
                {error.whyBlocked && <div>Why blocked: {error.whyBlocked}</div>}
                {error.howToResolve && <div>Resolution: {error.howToResolve}</div>}
              </div>
            )}

            <div>
              <label htmlFor="trf-sample" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Sample (must be SEALED or post-reception)
              </label>
              <select
                id="trf-sample"
                value={sampleId}
                onChange={(e) => setSampleId(e.target.value)}
                className={INPUT_CLASS}
              >
                {samples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sampleCode} ({s.currentStage}, Seal: {s.sealId ?? "NONE"})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="trf-org" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Receiving organisation
              </label>
              <select
                id="trf-org"
                value={toOrgId}
                onChange={(e) => setToOrgId(e.target.value)}
                className={INPUT_CLASS}
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.code} — {o.name} ({o.orgType}){" "}
                    {!o.isAuthorised ? "[UNAUTHORISED]" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="trf-notes" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Handover notes
              </label>
              <input
                id="trf-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <Button type="submit">Generate pending transfer and QR</Button>
          </form>
        </Panel>

        {result && (
          <Panel>
            <PanelHeader
              title={`Pending transfer created: ${result.transferRef}`}
              action={<StatusBadge label="PENDING RECEIVER ACK" tone={toneForStatus("PENDING")} mono />}
            />
            <div className="flex flex-wrap items-center gap-5 p-4 text-xs">
              <img
                src={result.qrDataUrl}
                alt="Transfer QR"
                className="h-32 w-32 border-2 border-[var(--color-ink-rule)] bg-white p-1"
              />
              <div className="space-y-2">
                <div className="text-[var(--color-ink-2)]">
                  Have Transport Personnel or the Receiving Lab scan this transfer code:
                </div>
                <div className="border-2 border-[var(--color-rule)] bg-[var(--color-paper-2)] px-2.5 py-1.5 text-xs font-bold text-[var(--color-ink)]">
                  {result.qrPayload}
                </div>
                <Link
                  href="/transfers?tab=receive"
                  className="inline-block font-bold text-[var(--color-accent)] hover:underline"
                >
                  Go to receive handover workbench
                </Link>
              </div>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
