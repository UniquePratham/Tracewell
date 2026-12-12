"use client";

import { friendlyError } from "@/lib/friendly-error";
import { LostSamplePanel } from "@/components/status/lost-sample-panel";
import { ChartFigure } from "@/components/charts/chart-figure";
import { LineChart } from "@/components/charts/line-chart";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell, loadSession } from "@/components/app-shell";
import { ArrowLeftRight, Clock, ExternalLink, GitBranch, LayoutGrid, FileSearch, Activity, Split } from "lucide-react";
import type { UserRole } from "@prisma/client";
import { Tabs, TabPanel } from "@/components/ui/tabs";
import { OverflowMenu } from "@/components/ui/overflow-menu";
import { canAdvanceStage, hasPermission, openReceivingOrgIds, STAGE_ACTOR_LABEL } from "@/lib/rbac";
import {
  CustodyLineageGraph,
  type LineageEdgeItem,
  type LineageNodeItem,
} from "@/components/graphs/custody-lineage-graph";
import { CustodyStepper } from "@/components/twin/custody-stepper";
import { assetPhase, sethuPhaseView } from "@/lib/sethu/state";
import { NEXT_STAGE } from "@/lib/custody/lifecycle";
import { RULE_ICON, SEVERITY_ICON, CONCEPT_ICON } from "@/components/ui/icons";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  SkeletonRows,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";
import { decodeSampleParam } from "@/lib/sample-code";

const NEXT_STAGE_MAP: Record<string, string | null> = NEXT_STAGE as Record<
  string,
  string | null
>;

interface TwinPayload {
  qrPayload: string;
  qrDataUrl: string;
  pendingActions: string[];
  metadataHashPreview: string;
  nextStage: string | null;
  evidenceGate: {
    nextStage: string | null;
    requiredEvidenceTypes: string[];
    presentEvidenceTypes: string[];
    missingEvidenceTypes: string[];
    satisfied: boolean;
  };
  chainVerification: {
    valid: boolean;
    checkedCount: number;
    reason?: string;
  };
  sample: {
    id: string;
    sampleCode: string;
    qrToken: string;
    category: string;
    currentStage: string;
    sealId: string | null;
    sealIntact: boolean;
    verificationStatus: string;
    collectionLocation: string | null;
    sampleType: {
      code: string;
      name: string;
      minTempC: number | null;
      maxTempC: number | null;
    };
    collectionOrgId: string;
    currentOrgId: string | null;
    transfers?: Array<{ toOrgId: string; status: string }>;
    collectionOrg: { code: string; name: string; dids: Array<{ did: string }> };
    currentOrg: { code: string; name: string; dids: Array<{ did: string }> } | null;
    currentCustodian: { name: string; role: string } | null;
    parentSample: { sampleCode: string } | null;
    sethuAsset: {
      sethuAssetId: string;
      creatorDid: string;
      currentOwnerDid: string;
      metadataHash: string;
      mediaHash: string;
      syncStatus: string;
    } | null;
    events: Array<{
      id: string;
      sequenceNumber: number;
      eventType: string;
      lifecycleStage: string | null;
      timestamp: string;
      location: string | null;
      currentEventHash: string;
      previousEventHash: string;
      sethuTxRef: string | null;
      correctsEventId: string | null;
      actorUser?: { name: string; role: string } | null;
      fromOrg?: { code: string } | null;
      toOrg?: { code: string } | null;
    }>;
    evidence: Array<{
      id: string;
      evidenceType: string;
      title: string;
      sha256: string;
      sethuMediaHash: string;
      storageDriver: string;
      isSimulated: boolean;
      createdAt: string;
    }>;
    sensorReadings: Array<{
      id: string;
      temperatureC: number;
      withinThreshold: boolean;
      isSimulated: boolean;
      location: string | null;
      recordedAt: string;
    }>;
    credentials: Array<{
      id: string;
      sethuCredentialId: string | null;
      milestoneType: string;
      schemaId: string;
      issuerDid: string;
      status: string;
    }>;
    incidents: Array<{
      id: string;
      errorType: string;
      severity: string;
      whatWentWrong: string;
      whyBlocked: string;
      howToResolve: string;
      resolutionStatus: string;
      detectedAt: string;
    }>;
  };
}

export default function SampleDigitalTwinPage() {
  const params = useParams<{ id: string }>();
  // The route param can arrive still URL-encoded ("WBS%20102"); decode it once.
  const sampleIdParam = decodeSampleParam(params.id);
  const [twin, setTwin] = useState<TwinPayload | null>(null);
  const [loadStatus, setLoadStatus] = useState<number | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [tab, setTabState] = useState("overview");
  useEffect(() => {
    void loadSession().then((sess) => {
      setRole((sess?.role as UserRole) ?? null);
      setOrgId(sess?.organisationId ?? null);
    });
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && ["overview", "evidence", "activity", "lineage"].includes(t)) setTabState(t);
  }, []);
  function setTab(id: string) {
    setTabState(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(window.history.state, "", url.toString());
  }
  const can = (perm: Parameters<typeof hasPermission>[1]) => !!role && hasPermission(role, perm);
  const [lineage, setLineage] = useState<{
    nodes: LineageNodeItem[];
    edges: LineageEdgeItem[];
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [sealInput, setSealInput] = useState("SEAL-TW-001");
  const [evTitle, setEvTitle] = useState("Tamper Seal Evidence");
  const [evType, setEvType] = useState("SEAL_EVIDENCE");
  const [evFile, setEvFile] = useState<File | null>(null);
  const [simTemp, setSimTemp] = useState("4.2");

  // Per-action pending flags. A disabled button is the only reliable guard
  // against a double submit; the API idempotency key is the second line.
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [sensorResult, setSensorResult] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  function isPending(key: string) {
    return pending[key] === true;
  }

  async function runAction(key: string, fn: () => Promise<void>) {
    if (pending[key]) return;
    setPending((p) => ({ ...p, [key]: true }));
    try {
      await fn();
    } finally {
      setPending((p) => ({ ...p, [key]: false }));
    }
  }

  async function loadAll() {
    const [twinRes, linRes] = await Promise.all([
      fetch(`/api/samples/${encodeURIComponent(sampleIdParam)}`),
      fetch(`/api/samples/${encodeURIComponent(sampleIdParam)}/lineage`),
    ]);
    if (twinRes.ok) {
      setTwin(await twinRes.json());
      setLoadStatus(null);
    } else {
      setLoadStatus(twinRes.status);
    }
    if (linRes.ok) {
      setLineage(await linRes.json());
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleIdParam]);

  async function handleAdvanceStage(targetStage: string) {
    await runAction("advance", async () => {
      setFeedback(null);
      const res = await fetch(`/api/samples/${encodeURIComponent(sampleIdParam)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetStage,
          sealId: targetStage === "SEALED" ? sealInput : undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        const missing: string[] = d.rule?.context?.missingEvidenceTypes ?? [];
        setFeedback({
          tone: "error",
          text: [
            d.error,
            missing.length > 0
              ? `Upload ${missing.join(", ")} in the evidence vault below, then retry.`
              : null,
            d.rule?.howToResolve ? `Resolution: ${d.rule.howToResolve}` : null,
          ]
            .filter(Boolean)
            .join(" "),
        });
      } else {
        setFeedback({ tone: "success", text: `Transitioned to ${targetStage}` });
      }
      await loadAll();
    });
  }

  async function handleRegisterSethuAsset() {
    await runAction("sethuAsset", async () => {
      setFeedback(null);
      const res = await fetch(
        `/api/samples/${encodeURIComponent(sampleIdParam)}/sethu-asset`,
        { method: "POST" }
      );
      const d = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", text: friendlyError(res.status, d.error, "Asset registration failed") });
      } else {
        setFeedback({
          tone: "success",
          text: `Sethu asset ${d.asset.sethuAssetId} queued locally (${d.asset.syncStatus}). Ledger confirmation is pending; use Flush outbox on the credentials page.`,
        });
      }
      await loadAll();
    });
  }

  async function handleUploadEvidence(e: React.FormEvent) {
    e.preventDefault();
    if (!twin || !evFile) return;
    await runAction("upload", async () => {
      setFeedback(null);
      const fd = new FormData();
      fd.append("file", evFile);
      fd.append("sampleId", twin.sample.id);
      fd.append("evidenceType", evType);
      fd.append("title", evTitle);
      const res = await fetch("/api/evidence/upload", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) {
        setFeedback({ tone: "error", text: friendlyError(res.status, d.error, "Evidence upload failed") });
      } else {
        setFeedback({
          tone: "success",
          text: `Encrypted and stored ${d.evidence.evidenceType} (SHA-256 ${d.evidence.sha256.slice(0, 16)}…)`,
        });
        setEvFile(null);
      }
      await loadAll();
    });
  }

  async function handleSimSensor(e: React.FormEvent) {
    e.preventDefault();
    if (!twin) return;
    await runAction("sensor", async () => {
      setSensorResult(null);
      // A fresh key per submission makes a repeat of the same reading replay
      // the first result instead of creating a second excursion incident.
      const idempotencyKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const res = await fetch("/api/sensors", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({
          sampleId: twin.sample.id,
          temperatureC: Number(simTemp),
          location: twin.sample.currentOrg?.name ?? "Cold Chain Monitor",
          isSimulated: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setSensorResult({ tone: "error", text: friendlyError(res.status, d.error, "Sensor log failed") });
      } else if (d.alertIncident) {
        setSensorResult({
          tone: "error",
          text: `Excursion recorded: ${d.alertIncident.whatWentWrong} One incident was created for this reading.`,
        });
      } else {
        setSensorResult({
          tone: "success",
          text: `Simulated reading ${simTemp}°C recorded within threshold`,
        });
      }
      await loadAll();
    });
  }

  if (!twin && loadStatus) {
    const forbidden = loadStatus === 403;
    return (
      <AppShell title="Sample Digital Twin" subtitle={`Sample ${sampleIdParam}`}>
        <Panel>
          <LostSamplePanel
            headingLevel={2}
            code={String(loadStatus)}
            title={
              forbidden
                ? "This sample is outside your organisation's custody"
                : loadStatus === 404
                  ? `No sample on record as “${sampleIdParam}”`
                  : "This sample could not be loaded"
            }
            body={
              forbidden
                ? "Only organisations that have held or are receiving this sample can open its twin. A verifier or the public portal can still check its proof."
                : loadStatus === 404
                  ? "Check the code on the label or scan its QR. Sample codes look like TW-001-H2VL."
                  : "The server did not return this sample. Try again in a moment."
            }
          />
        </Panel>
      </AppShell>
    );
  }

  if (!twin) {
    return (
      <AppShell title="Sample Digital Twin" subtitle={`Resolving sample ${sampleIdParam}`}>
        <Panel>
          <SkeletonRows rows={6} />
        </Panel>
      </AppShell>
    );
  }

  const s = twin.sample;
  const nextStage = NEXT_STAGE_MAP[s.currentStage];
  const openIncidents = s.incidents.filter((i) => i.resolutionStatus === "OPEN");
  // Offer the next stage only to someone who can do it; everyone else sees who
  // it is waiting for. The stage API still makes the real decision.
  const canAdvance =
    !!nextStage && !!role && !!orgId &&
    canAdvanceStage(
      { role, organisationId: orgId },
      nextStage,
      s.currentOrgId ?? s.collectionOrgId,
      openReceivingOrgIds(s.transfers ?? [])
    );
  const nextActor = nextStage ? STAGE_ACTOR_LABEL[nextStage as keyof typeof STAGE_ACTOR_LABEL] : undefined;

  return (
    <AppShell
      title={`Digital Evidence Twin: ${s.sampleCode}`}
      subtitle={`${s.category} (${s.sampleType.name})`}
    >
      <div className="space-y-5">
        <Panel>
          <PanelHeader
            title="11-stage custody sequence"
            action={
              <OverflowMenu
                actions={[
                  { label: "Send a custody transfer", href: `/transfers?tab=send&sampleId=${s.id}`, icon: ArrowLeftRight, disabled: !can("transfer:initiate") || (role !== "PLATFORM_ADMIN" && orgId !== (s.currentOrgId ?? s.collectionOrgId)) },
                  { label: "Split into aliquots", href: `/lineage?sample=${encodeURIComponent(s.sampleCode)}`, icon: Split, disabled: !can("sample:split_aliquot") },
                  { label: "Full custody timeline", href: `/samples/${encodeURIComponent(s.sampleCode)}/timeline`, icon: Clock },
                  { label: "Open public verification", href: `/verify?token=${encodeURIComponent(s.qrToken)}`, icon: ExternalLink },
                ]}
              />
            }
          />
          <div className="p-3">
            <CustodyStepper currentStage={s.currentStage} />
          </div>
        </Panel>

        {feedback && (
          <div
            role="status"
            style={{
              backgroundColor:
                feedback.tone === "error"
                  ? "var(--tone-danger-bg)"
                  : "var(--tone-success-bg)",
              borderColor:
                feedback.tone === "error"
                  ? "var(--tone-danger-border)"
                  : "var(--tone-success-border)",
              color:
                feedback.tone === "error"
                  ? "var(--tone-danger-fg)"
                  : "var(--tone-success-fg)",
            }}
            className="border-2 px-4 py-2.5 text-xs font-medium"
          >
            {feedback.text}
          </div>
        )}

        {openIncidents.length > 0 && (
          <Panel>
            <PanelHeader
              title={`Active error prevention alerts (${openIncidents.length})`}
              subtitle="Blocked operational events requiring authorised review"
              action={
                <Link href="/incidents" className="text-xs font-bold text-[var(--color-accent)] underline">
                  Open incident centre
                </Link>
              }
            />
            <div className="divide-y divide-[var(--color-rule)] px-4">
              {openIncidents.map((inc) => {
                const RuleIcon = RULE_ICON[inc.errorType] ?? CONCEPT_ICON.alert;
                const SevIcon = SEVERITY_ICON[inc.severity] ?? CONCEPT_ICON.alert;
                return (
                  <div key={inc.id} className="space-y-1 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <RuleIcon
                          className="h-3.5 w-3.5 text-[var(--color-accent)]"
                          aria-hidden="true"
                        />
                        <StatusBadge label={inc.errorType} tone="danger" mono />
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <SevIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <StatusBadge label={inc.severity} tone="danger" mono />
                      </span>
                    </div>
                    <div className="font-bold text-[var(--color-ink)]">{inc.whatWentWrong}</div>
                    <div className="text-[var(--color-ink-2)]">Why blocked: {inc.whyBlocked}</div>
                    <div className="text-[var(--color-muted)]">Resolution: {inc.howToResolve}</div>
                  </div>
                );
              })}
            </div>
          </Panel>
        )}

        <Tabs
          label="Sample twin sections"
          idBase="twin"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview", icon: LayoutGrid },
            { id: "evidence", label: "Evidence", icon: FileSearch, count: s.evidence.length },
            { id: "activity", label: "Activity", icon: Activity, count: s.events.length },
            { id: "lineage", label: "Lineage", icon: GitBranch },
          ]}
        />

        {tab === "overview" && (
        <TabPanel idBase="twin" id="overview">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
          <Panel className="lg:col-span-4">
            <PanelHeader title="Identity and opaque QR" />
            <div className="space-y-3 p-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-2">
                  <div>
                    <div className="text-[11px] text-[var(--color-muted)]">Sample ID</div>
                    <div className="text-base font-extrabold text-[var(--color-ink)]">
                      {s.sampleCode}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--color-muted)]">QR token (opaque)</div>
                    <div className="truncate text-[11px] text-[var(--color-ink-2)]">{s.qrToken}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--color-muted)]">Tamper seal</div>
                    <div className="flex items-center gap-2 text-xs">
                      <span>{s.sealId ?? "Not sealed"}</span>
                      <StatusBadge
                        label={s.sealIntact ? "INTACT" : "BROKEN"}
                        tone={s.sealIntact ? "success" : "danger"}
                      />
                    </div>
                  </div>
                  {s.parentSample && (
                    <div>
                      <div className="text-[11px] text-[var(--color-muted)]">Parent sample</div>
                      <Link
                        href={`/samples/${encodeURIComponent(s.parentSample.sampleCode)}`}
                        className="text-xs font-bold text-[var(--color-accent)] hover:underline"
                      >
                        {s.parentSample.sampleCode}
                      </Link>
                    </div>
                  )}
                </div>
                <img
                  src={twin.qrDataUrl}
                  alt={`QR for ${s.sampleCode}`}
                  className="h-28 w-28 border-2 border-[var(--color-ink-rule)] bg-white p-1"
                />
              </div>
              <div className="border-t border-[var(--color-rule)] pt-2 text-[11px] text-[var(--color-muted)]">
                Verification link:{" "}
                <Link
                  href={`/verify?token=${encodeURIComponent(s.qrToken)}`}
                  className="font-bold text-[var(--color-accent)] hover:underline"
                >
                  /verify?token={s.qrToken}
                </Link>
              </div>
            </div>
          </Panel>

          <Panel className="lg:col-span-4">
            <PanelHeader title="Current operational state" />
            <div className="space-y-3 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)]">Lifecycle stage</span>
                <StatusBadge label={s.currentStage} tone={toneForStatus(s.currentStage)} mono />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)]">Custodian org</span>
                <span className="font-bold text-[var(--color-ink)]">
                  {s.currentOrg?.code ?? s.collectionOrg.code}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)]">Custodian officer</span>
                <span className="text-[var(--color-ink-2)]">
                  {s.currentCustodian?.name ?? "Unassigned"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)]">Event hash chain</span>
                <StatusBadge
                  label={
                    twin.chainVerification.valid
                      ? `VALID (${twin.chainVerification.checkedCount})`
                      : "BROKEN"
                  }
                  tone={twin.chainVerification.valid ? "success" : "danger"}
                  mono
                />
              </div>

              {nextStage && !canAdvance && (
                <div className="border-t-2 border-[var(--color-rule)] pt-3 text-[11px] text-[var(--color-muted)]">
                  Next step: <span className="font-bold text-[var(--color-ink-2)]">{nextStage}</span>
                  {nextActor ? `, done by ${nextActor}.` : "."}
                </div>
              )}

              {nextStage && canAdvance && (
                <div className="space-y-2 border-t-2 border-[var(--color-rule)] pt-3">
                  {nextStage === "SEALED" && (
                    <div>
                      <label htmlFor="twin-seal-input" className="mb-1 block text-[11px] font-medium text-[var(--color-ink-2)]">
                        Seal ID
                      </label>
                      <input
                        id="twin-seal-input"
                        type="text"
                        value={sealInput}
                        onChange={(e) => setSealInput(e.target.value)}
                        placeholder="Seal ID (e.g. SEAL-TW-001)"
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}

                  {twin.evidenceGate.requiredEvidenceTypes.length > 0 && (
                    <div
                      className="border-2 px-2.5 py-2 text-[11px]"
                      style={{
                        backgroundColor: twin.evidenceGate.satisfied
                          ? "var(--tone-success-bg)"
                          : "var(--tone-warning-bg)",
                        borderColor: twin.evidenceGate.satisfied
                          ? "var(--tone-success-border)"
                          : "var(--tone-warning-border)",
                        color: twin.evidenceGate.satisfied
                          ? "var(--tone-success-fg)"
                          : "var(--tone-warning-fg)",
                      }}
                    >
                      <div className="font-bold">
                        {twin.evidenceGate.satisfied
                          ? `Evidence gate satisfied for ${nextStage}`
                          : `Evidence required before ${nextStage}`}
                      </div>
                      <div className="mt-1">
                        Required: {twin.evidenceGate.requiredEvidenceTypes.join(", ")}
                      </div>
                      {!twin.evidenceGate.satisfied && (
                        <div className="mt-1">
                          Missing: {twin.evidenceGate.missingEvidenceTypes.join(", ")}.
                          Upload each type in the{" "}
                          <button type="button" onClick={() => setTab("evidence")} className="font-bold underline">
                            Evidence tab
                          </button>
                          , then retry.
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      onClick={() => void handleAdvanceStage(nextStage)}
                      disabled={isPending("advance")}
                    >
                      {isPending("advance")
                        ? "Advancing…"
                        : `Advance to ${nextStage}`}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Panel>

          <Panel className="lg:col-span-4">
            <PanelHeader
              title="Sethu decentralised trust"
              subtitle="Distinguishes local DB state from Sethu ledger"
            />
            <div className="space-y-2.5 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)]">Trust status</span>
                <StatusBadge
                  label={s.verificationStatus}
                  tone={toneForStatus(s.verificationStatus)}
                  mono
                />
              </div>
              <div>
                <div className="text-[11px] text-[var(--color-muted)]">Collection org DID</div>
                <div className="truncate text-[11px] text-[var(--color-ink-2)]">
                  {s.collectionOrg.dids[0]?.did ?? "Not provisioned"}
                </div>
              </div>
              {s.sethuAsset ? (
                <div className="space-y-1 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-bold">
                      {s.sethuAsset.sethuAssetId}
                    </span>
                    <StatusBadge
                      label={sethuPhaseView(assetPhase(s.sethuAsset.syncStatus)).label}
                      tone={sethuPhaseView(assetPhase(s.sethuAsset.syncStatus)).tone}
                      mono
                    />
                  </div>
                  <div className="text-[10px] text-[var(--color-muted)]">
                    {sethuPhaseView(assetPhase(s.sethuAsset.syncStatus)).detail}
                  </div>
                  <div className="truncate text-[10px] text-[var(--color-muted)]">
                    Holder DID at last sync: {s.sethuAsset.currentOwnerDid}
                  </div>
                  <div className="truncate text-[10px] text-[var(--color-muted)]">
                    Meta Hash: {s.sethuAsset.metadataHash}
                  </div>
                  {assetPhase(s.sethuAsset.syncStatus) !== "CONFIRMED" && (
                    <Link
                      href="/credentials"
                      className="inline-block pt-1 text-[10px] font-bold text-[var(--color-accent)] hover:underline"
                    >
                      Flush outbox to submit to Sethu
                    </Link>
                  )}
                </div>
              ) : !can("sethu:manage") ? (
                <div className="border-2 border-[var(--color-rule)] bg-[var(--color-paper-2)] p-2.5 text-[11px] text-[var(--color-muted)]">
                  Not registered on Sethu yet. A platform admin registers samples as Sethu assets.
                </div>
              ) : (
                <Button
                  type="button"
                  onClick={handleRegisterSethuAsset}
                  disabled={isPending("sethuAsset")}
                  className="w-full"
                >
                  {isPending("sethuAsset")
                    ? "Registering…"
                    : "Register sample as Sethu asset"}
                </Button>
              )}
              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-[var(--color-muted)]">
                  Sethu credentials: {s.credentials.length}
                </span>
                <Link href="/credentials" className="font-bold text-[var(--color-accent)] hover:underline">
                  Manage VCs
                </Link>
              </div>
            </div>
          </Panel>
        </div>

        </TabPanel>
        )}

        {tab === "lineage" && (
        <TabPanel idBase="twin" id="lineage">
        {lineage ? (
          <Panel>
            <PanelHeader
              title="Interactive sample lineage graph"
              subtitle="Parent-child divisions preserve independent custody histories"
              action={
                can("sample:split_aliquot") ? (
                  <Link href={`/lineage?sample=${encodeURIComponent(s.sampleCode)}`}>
                    <Button variant="secondary">Split aliquots</Button>
                  </Link>
                ) : undefined
              }
            />
            <div className="p-4">
              <CustodyLineageGraph nodesData={lineage.nodes} edgesData={lineage.edges} />
            </div>
          </Panel>
        ) : (
          <Panel>
            <div className="p-6 text-center text-xs text-[var(--color-muted)]">Lineage could not be loaded for this sample.</div>
          </Panel>
        )}
        </TabPanel>
        )}

        {tab === "evidence" && (
        <TabPanel idBase="twin" id="evidence">
          <Panel>
            <PanelHeader
              title={`Encrypted evidence vault (${s.evidence.length})`}
              subtitle="AES-256-GCM encrypted in private storage; SHA-256 verified on download"
            />
            <div className="space-y-3 p-4">
              {can("evidence:upload") && (
              <form
                onSubmit={handleUploadEvidence}
                className="grid gap-2 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] p-3 sm:grid-cols-2"
              >
                <div>
                  <label htmlFor="ev-type" className="mb-1 block text-[11px] font-medium text-[var(--color-ink-2)]">
                    Evidence type
                  </label>
                  <select
                    id="ev-type"
                    value={evType}
                    onChange={(e) => setEvType(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="SEAL_EVIDENCE">SEAL_EVIDENCE</option>
                    <option value="PHOTOGRAPH">PHOTOGRAPH</option>
                    <option value="DOCUMENT">DOCUMENT</option>
                    <option value="CALIBRATION_RECORD">CALIBRATION_RECORD</option>
                    <option value="TEST_REPORT">TEST_REPORT</option>
                    <option value="HANDOVER_ACK">HANDOVER_ACK</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ev-title" className="mb-1 block text-[11px] font-medium text-[var(--color-ink-2)]">
                    Title
                  </label>
                  <input
                    id="ev-title"
                    type="text"
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="Evidence title"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="ev-file" className="mb-1 block text-[11px] font-medium text-[var(--color-ink-2)]">
                    File
                  </label>
                  <input
                    id="ev-file"
                    type="file"
                    onChange={(e) => setEvFile(e.target.files?.[0] ?? null)}
                    className="w-full text-xs"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={!evFile || isPending("upload")}
                  className="sm:col-span-2"
                >
                  {isPending("upload")
                    ? "Encrypting and uploading…"
                    : "Encrypt and upload evidence"}
                </Button>
              </form>
              )}

              <div className="divide-y divide-[var(--color-rule)]">
                {s.evidence.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--color-ink)]">{ev.title}</div>
                      <div className="truncate text-[11px] text-[var(--color-muted)]">
                        {ev.evidenceType} ({ev.storageDriver}) SHA-256 {ev.sha256.slice(0, 16)}...
                      </div>
                    </div>
                    <a
                      href={`/api/evidence/${ev.id}/download`}
                      target="_blank"
                      rel="noreferrer"
                      className="wayfind-btn shrink-0 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-2.5 py-1 text-[11px] font-bold hover:bg-[var(--color-paper-2)]"
                    >
                      Verify and download
                    </a>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </TabPanel>
        )}

        {tab === "activity" && (
        <TabPanel idBase="twin" id="activity">
          <Panel>
            <PanelHeader
              title="Storage telemetry and custody events"
              subtitle={`Configured range: ${s.sampleType.minTempC ?? "-"}°C to ${s.sampleType.maxTempC ?? "-"}°C`}
              action={
                <Link
                  href={`/samples/${encodeURIComponent(s.sampleCode)}/timeline`}
                  className="text-xs font-bold text-[var(--color-accent)] hover:underline"
                >
                  Full timeline
                </Link>
              }
            />
            <div className="space-y-4 p-4">
              {can("evidence:upload") && (
              <form
                onSubmit={handleSimSensor}
                className="flex flex-wrap items-center gap-2 border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] p-2.5"
              >
                <StatusBadge label="SIMULATED TELEMETRY" tone="warning" mono />
                <label htmlFor="sim-temp" className="sr-only">
                  Simulated temperature in Celsius
                </label>
                <input
                  id="sim-temp"
                  type="number"
                  step="0.1"
                  aria-label="Simulated temperature in Celsius"
                  value={simTemp}
                  onChange={(e) => setSimTemp(e.target.value)}
                  className={`${INPUT_CLASS} w-24`}
                />
                <span className="text-xs text-[var(--color-muted)]">°C</span>
                <Button
                  type="submit"
                  variant="secondary"
                  disabled={isPending("sensor")}
                >
                  {isPending("sensor") ? "Logging…" : "Log simulated reading"}
                </Button>
              </form>
              )}

              {sensorResult && (
                <div
                  role="status"
                  style={{
                    backgroundColor:
                      sensorResult.tone === "error"
                        ? "var(--tone-danger-bg)"
                        : "var(--tone-success-bg)",
                    borderColor:
                      sensorResult.tone === "error"
                        ? "var(--tone-danger-border)"
                        : "var(--tone-success-border)",
                    color:
                      sensorResult.tone === "error"
                        ? "var(--tone-danger-fg)"
                        : "var(--tone-success-fg)",
                  }}
                  className="border-2 px-3 py-2 text-[11px] font-medium"
                >
                  {sensorResult.text}
                </div>
              )}

              <TemperatureChart
                readings={s.sensorReadings}
                minC={s.sampleType.minTempC}
                maxC={s.sampleType.maxTempC}
              />

              <div className="space-y-2">
                {s.events.slice(-6).reverse().map((evt) => (
                  <div
                    key={evt.id}
                    className="border-2 border-[var(--color-rule)] bg-[var(--color-paper)] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--color-ink)]">
                        #{evt.sequenceNumber} {evt.eventType}
                      </span>
                      <span className="text-[11px] text-[var(--color-muted)]">
                        {new Date(evt.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-[var(--color-muted)]">
                      Hash: {evt.currentEventHash}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </TabPanel>
        )}
      </div>
    </AppShell>
  );
}

function TemperatureChart({
  readings,
  minC,
  maxC,
}: {
  readings: Array<{ temperatureC: number; withinThreshold: boolean; isSimulated: boolean; recordedAt: string }>;
  minC: number | null;
  maxC: number | null;
}) {
  const rows = readings.slice().reverse();
  const fmt = (withSeconds: boolean) =>
    rows.map((r) =>
      new Date(r.recordedAt).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        ...(withSeconds ? { second: "2-digit" } : {}),
      })
    );
  // Readings logged within the same minute need seconds to stay distinguishable.
  const minuteLabels = fmt(false);
  const labels =
    new Set(minuteLabels).size < minuteLabels.length ? fmt(true) : minuteLabels;
  const outside = rows.filter((r) => !r.withinThreshold).length;
  const anySimulated = rows.some((r) => r.isSimulated);
  const hasBand = minC != null && maxC != null;
  const latest = rows[rows.length - 1];
  return (
    <ChartFigure
      title="Storage temperature"
      subtitle={
        hasBand
          ? `Shaded band is the safe range for this sample type, ${minC}°C to ${maxC}°C`
          : "No safe range configured for this sample type"
      }
      badge={anySimulated ? <StatusBadge label="SIMULATED" tone="warning" mono /> : undefined}
      empty={rows.length === 0}
      emptyText="No temperature readings logged for this sample yet."
      summary={
        rows.length === 0
          ? "No temperature readings."
          : `${rows.length} readings${anySimulated ? " (simulated telemetry)" : ""}. Latest ${latest.temperatureC}°C. ${outside} outside the safe range${hasBand ? ` of ${minC} to ${maxC}°C` : ""}.`
      }
      table={{
        columns: ["Recorded", "Temperature (°C)", "Within range"],
        rows: rows.map((r, i) => [labels[i], r.temperatureC, r.withinThreshold ? "Yes" : "No"]),
      }}
    >
      <LineChart
        labels={labels}
        yUnit="°C"
        ariaLabel="Storage temperature over time"
        band={hasBand ? { min: minC as number, max: maxC as number, label: "Safe range" } : undefined}
        series={[
          {
            key: "temp",
            label: "Temperature",
            color: "var(--chart-1)",
            values: rows.map((r) => r.temperatureC),
          },
        ]}
      />
    </ChartFigure>
  );
}
