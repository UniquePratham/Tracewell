"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { ChartFigure, humanize } from "@/components/charts/chart-figure";
import { BarList } from "@/components/charts/bar-list";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";
import {
  credentialPhase,
  outboxPhaseView,
  sethuPhaseView,
} from "@/lib/sethu/state";
import { JOB_ICON, PHASE_ICON, CONCEPT_ICON } from "@/components/ui/icons";

interface CredentialRow {
  id: string;
  sethuCredentialId: string | null;
  milestoneType: string;
  schemaId: string;
  issuerDid: string;
  holderDid: string;
  status: string;
  issuedAt: string | null;
  sample: { sampleCode: string };
}

interface OutboxRow {
  id: string;
  jobType: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  lastHttpStatus: number | null;
}

interface Feedback {
  tone: "success" | "error" | "info";
  text: string;
}

export default function SethuCredentialsPage() {
  const [credentials, setCredentials] = useState<CredentialRow[]>([]);
  const [samples, setSamples] = useState<Array<{ id: string; sampleCode: string }>>([]);
  const [dids, setDids] = useState<Array<{ did: string; label: string; roleLabel: string; isSandboxSimulated?: boolean; organisation?: { code: string } }>>([]);
  const [schemas, setSchemas] = useState<Array<{ schemaId: string; sethuStatus: string; credentialType: string; isExternalShared: boolean }>>([]);
  const [issuers, setIssuers] = useState<Array<{ issuerDid: string; schemaId: string; status: string }>>([]);
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [me, setMe] = useState<{
    organisationId: string;
    organisationCode: string;
    role: string;
  } | null>(null);

  const [sampleId, setSampleId] = useState("");
  const [milestoneType, setMilestoneType] = useState("TEST_COMPLETION");
  const [schemaId, setSchemaId] = useState("tracewell-sample-lifecycle-v1");
  const [msg, setMsg] = useState<Feedback | null>(null);
  const [pending, setPending] = useState<Record<string, boolean>>({});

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

  // The schema and issuer must both be approved before Sethu will accept a
  // credential. Surface that up front instead of letting the operator discover
  // it from a failed submit.
  const lifecycleSchema = schemas.find(
    (s) => s.schemaId === "tracewell-sample-lifecycle-v1"
  );
  const [issuance, setIssuance] = useState<{ orgDid: boolean; schemaActive: boolean; issuerApproved: boolean } | null>(null);
  const schemaReady = lifecycleSchema?.sethuStatus === "ACTIVE" || issuance?.schemaActive === true;
  const approvedIssuers = issuers.filter(
    (i) => i.schemaId === "tracewell-sample-lifecycle-v1" && i.status === "APPROVED"
  );
  const issuerReady = approvedIssuers.length > 0 || issuance?.issuerApproved === true;

  // The issuing organisation must itself hold an active Sethu DID. Without this
  // check the operator only learns it from a 422 after submitting.
  const myOrgDid = me
    ? dids.find(
        (d) =>
          d.organisation?.code === me.organisationCode &&
          d.roleLabel !== "holder"
      )
    : undefined;
  const orgDidReady = Boolean(myOrgDid) || issuance?.orgDid === true;

  // Readiness is unknown until the first load returns; showing "blocked" before
  // then flashes a false warning on every visit.
  const readinessKnown = Boolean(me) && (issuance !== null || dids.length > 0);
  const issuanceBlockedReason = !orgDidReady
    ? `Your organisation (${me?.organisationCode ?? "unknown"}) has no active Sethu DID. Run Bootstrap and sync, or sign in as an organisation that has one.`
    : !schemaReady
      ? `Schema tracewell-sample-lifecycle-v1 is ${lifecycleSchema?.sethuStatus ?? "not registered"} on Sethu. An organiser must approve it before credentials can be issued.`
      : !issuerReady
        ? `No issuer DID is APPROVED for this schema yet (current: ${issuers
            .filter((i) => i.schemaId === "tracewell-sample-lifecycle-v1")
            .map((i) => i.status)
            .join(", ") || "none requested"}). An organiser must approve the issuer request.`
        : null;

  async function loadAll() {
    const [cRes, sRes, bRes, oRes, meRes] = await Promise.all([
      fetch("/api/credentials"),
      fetch("/api/samples"),
      fetch("/api/sethu/bootstrap"),
      fetch("/api/sethu/outbox"),
      fetch("/api/auth/me"),
    ]);
    if (cRes.ok) {
      const cd = await cRes.json();
      setCredentials(cd.credentials ?? []);
      setIssuance(cd.issuance ?? null);
    }
    if (sRes.ok) {
      const sd = await sRes.json();
      setSamples(sd.samples ?? []);
      if (!sampleId && sd.samples?.[0]) setSampleId(sd.samples[0].id);
    }
    if (bRes.ok) {
      const bd = await bRes.json();
      setDids(bd.dids ?? []);
      setSchemas(bd.schemas ?? []);
      setIssuers(bd.issuers ?? []);
    }
    if (oRes.ok) setOutbox((await oRes.json()).jobs ?? []);
    if (meRes.ok) {
      const md = await meRes.json();
      if (md.user) setMe(md.user);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleBootstrap() {
    await runAction("bootstrap", async () => {
      setMsg(null);
      const res = await fetch("/api/sethu/bootstrap", { method: "POST" });
      const d = await res.json();
      if (!res.ok) {
        setMsg({ tone: "error", text: friendlyError(res.status, d.error, "Bootstrap failed") });
      } else {
        setMsg({
          tone: "info",
          text: `Synced Sethu DIDs, schemas, and issuer approval checks. Schema status: ${d.schemaSummary?.tracewellSchemaStatus ?? "unknown"}.`,
        });
      }
      await loadAll();
    });
  }

  async function handleDispatchOutbox() {
    await runAction("outbox", async () => {
      const res = await fetch("/api/sethu/outbox", { method: "POST" });
      const d = await res.json();
      if (!res.ok) {
        setMsg({ tone: "error", text: friendlyError(res.status, d.error, "Outbox dispatch failed") });
      } else {
        const s = d.summary ?? {};
        setMsg({
          tone: s.deadLettered > 0 ? "error" : "info",
          text: `Outbox dispatched: ${s.completed ?? 0} completed, ${s.retried ?? 0} retried, ${s.deadLettered ?? 0} dead-lettered.`,
        });
      }
      await loadAll();
    });
  }

  async function handleIssue(e: React.FormEvent) {
    e.preventDefault();
    await runAction("issue", async () => {
      setMsg(null);
      const res = await fetch("/api/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId, milestoneType, schemaId }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg({
          tone: "error",
          text: d.blockingReason ?? friendlyError(res.status, d.error, "Credential issuance failed"),
        });
      } else {
        setMsg({
          tone: d.phase === "CONFIRMED" ? "success" : "info",
          text: d.message,
        });
      }
      await loadAll();
    });
  }

  async function handleStatusAction(
    credId: string,
    action: "REVOKE" | "SUSPEND" | "REINSTATE"
  ) {
    await runAction(`status:${credId}:${action}`, async () => {
      setMsg(null);
      const res = await fetch(`/api/credentials/${credId}/status-action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg({ tone: "error", text: friendlyError(res.status, d.error, "Status update failed") });
      } else {
        setMsg({
          tone: "info",
          text: `${action} queued for ${credId.slice(0, 8)}… Current status: ${d.credential?.status ?? "unknown"}. Flush the outbox to submit it to Sethu.`,
        });
      }
      await loadAll();
    });
  }

  return (
    <AppShell
      title="Sethu credentials, DIDs, and outbox"
      subtitle="Manage organisation DIDs, schema and issuer approvals, milestone credentials, and revocation"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            onClick={handleBootstrap}
            disabled={isPending("bootstrap")}
          >
            {isPending("bootstrap")
              ? "Syncing…"
              : "Bootstrap and sync Sethu DIDs and schemas"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleDispatchOutbox}
            disabled={isPending("outbox")}
          >
            {isPending("outbox") ? "Dispatching…" : "Flush Sethu outbox queue"}
          </Button>
        </div>

        {msg && (
          <div
            role="status"
            style={{
              backgroundColor:
                msg.tone === "error"
                  ? "var(--tone-danger-bg)"
                  : msg.tone === "success"
                    ? "var(--tone-success-bg)"
                    : "var(--tone-info-bg)",
              borderColor:
                msg.tone === "error"
                  ? "var(--tone-danger-border)"
                  : msg.tone === "success"
                    ? "var(--tone-success-border)"
                    : "var(--tone-info-border)",
              color:
                msg.tone === "error"
                  ? "var(--tone-danger-fg)"
                  : msg.tone === "success"
                    ? "var(--tone-success-fg)"
                    : "var(--tone-info-fg)",
            }}
            className="border-2 px-4 py-2 text-xs"
          >
            {msg.text}
          </div>
        )}

        {credentials.length > 0 && <CredentialStatusChart credentials={credentials} />}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
          <Panel className="lg:col-span-5">
            <PanelHeader title="Issue milestone credential" />
            {me && !orgDidReady ? (
              <div className="space-y-2 p-4 text-xs text-[var(--color-ink-2)]">
                <p className="font-bold text-[var(--color-ink)]">
                  Your organisation ({me.organisationCode}) does not issue credentials.
                </p>
                <p>
                  Credentials are signed by the organisation that performed the
                  milestone, using its own Sethu DID (for example Lab B reception
                  for SAMPLE_RECEPTION). {me.organisationCode} has no issuer DID, so
                  the issue form is hidden for this account. You can still review
                  issued credentials, schemas, issuers and the outbox here.
                </p>
              </div>
            ) : (
            <form onSubmit={handleIssue} className="space-y-3 p-4 text-xs">
              <div>
                <label htmlFor="cred-sample" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                  Sample
                </label>
                <select
                  id="cred-sample"
                  value={sampleId}
                  onChange={(e) => setSampleId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {samples.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sampleCode}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cred-milestone" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                  Milestone type
                </label>
                <select
                  id="cred-milestone"
                  value={milestoneType}
                  onChange={(e) => setMilestoneType(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="SAMPLE_COLLECTION">SAMPLE_COLLECTION</option>
                  <option value="SAMPLE_SEALING">SAMPLE_SEALING</option>
                  <option value="CUSTODY_TRANSFER">CUSTODY_TRANSFER</option>
                  <option value="SAMPLE_RECEPTION">SAMPLE_RECEPTION</option>
                  <option value="TEST_COMPLETION">TEST_COMPLETION</option>
                </select>
              </div>
              <div>
                <label htmlFor="cred-schema" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                  Schema ID
                </label>
                <input
                  id="cred-schema"
                  type="text"
                  value={schemaId}
                  onChange={(e) => setSchemaId(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <Button
                type="submit"
                disabled={isPending("issue") || !sampleId || Boolean(issuanceBlockedReason)}
              >
                {isPending("issue") ? "Issuing…" : "Issue Sethu credential"}
              </Button>

              {readinessKnown && issuanceBlockedReason && (
                <div
                  role="status"
                  style={{
                    backgroundColor: "var(--tone-warning-bg)",
                    borderColor: "var(--tone-warning-border)",
                    color: "var(--tone-warning-fg)",
                  }}
                  className="border-2 px-2.5 py-2 text-[11px]"
                >
                  <div className="font-bold">Issuance is blocked</div>
                  <div className="mt-1">{issuanceBlockedReason}</div>
                </div>
              )}
            </form>
            )}
          </Panel>

          <Panel className="lg:col-span-7">
            <PanelHeader
              title={`Issued credentials (${credentials.length})`}
              subtitle="Supports real-time Sethu revoke, suspend, and reinstate"
            />
            <div className="divide-y divide-[var(--color-rule)]">
              {credentials.length === 0 && (
                <div className="px-4 py-6 text-center text-xs text-[var(--color-muted)]">
                  No credentials yet. Issue one from the form to see its Sethu
                  phase here.
                </div>
              )}
              {credentials.map((c) => {
                const phase = sethuPhaseView(
                  credentialPhase(c.status, c.sethuCredentialId)
                );
                return (
                  <div key={c.id} className="space-y-1.5 p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/samples/${encodeURIComponent(c.sample.sampleCode)}`}
                          className="font-bold text-[var(--color-accent)] hover:underline"
                        >
                          {c.sample.sampleCode}
                        </Link>
                        <span className="text-[var(--color-ink-2)]">{c.milestoneType}</span>
                        <StatusBadge label={c.status} tone={toneForStatus(c.status)} mono />
                        <StatusBadge label={phase.label} tone={phase.tone} mono />
                      </div>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isPending(`status:${c.id}:SUSPEND`)}
                          onClick={() => void handleStatusAction(c.id, "SUSPEND")}
                        >
                          Suspend
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isPending(`status:${c.id}:REINSTATE`)}
                          onClick={() => void handleStatusAction(c.id, "REINSTATE")}
                        >
                          Reinstate
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          disabled={isPending(`status:${c.id}:REVOKE`)}
                          onClick={() => void handleStatusAction(c.id, "REVOKE")}
                        >
                          Revoke
                        </Button>
                      </div>
                    </div>
                    <div className="truncate text-[11px] text-[var(--color-muted)]">
                      Cred ID: {c.sethuCredentialId ?? "(not on ledger yet)"} (Schema: {c.schemaId})
                    </div>
                    <div className="text-[11px] text-[var(--color-muted)]">{phase.detail}</div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Panel>
            <PanelHeader title={`Organisation DIDs (${dids.length})`} />
            <div className="divide-y divide-[var(--color-rule)] p-3 text-[11px]">
              {dids.map((d) => (
                <div key={d.did} className="py-2">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold text-[var(--color-ink)]">
                    {d.organisation?.code ?? d.label} ({d.roleLabel})
                    {d.isSandboxSimulated && (
                      <span
                        title="A real Sethu DID, created and held by the hackathon sandbox team account on the organisation's behalf"
                        className="border border-[var(--color-rule)] px-1 py-px text-[9px] font-medium text-[var(--color-muted)]"
                      >
                        sandbox-held
                      </span>
                    )}
                  </div>
                  <div className="truncate text-[10px] text-[var(--color-muted)]">{d.did}</div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title={`Schemas and issuers (${schemas.length} / ${issuers.length})`} />
            <div className="divide-y divide-[var(--color-rule)] p-3 text-[11px]">
              {issuers.map((i) => (
                <div key={`${i.issuerDid}-${i.schemaId}`} className="flex items-center justify-between py-2">
                  <span className="truncate text-[10px]">{i.schemaId}</span>
                  <StatusBadge label={i.status} tone={toneForStatus(i.status)} mono />
                </div>
              ))}
              {schemas.slice(0, 6).map((s) => (
                <div key={s.schemaId} className="flex items-center justify-between py-2">
                  <span className="truncate text-[10px]">
                    {s.schemaId} {s.isExternalShared ? "(shared)" : ""}
                  </span>
                  <StatusBadge label={s.sethuStatus} tone={toneForStatus(s.sethuStatus)} mono />
                </div>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title={`Sethu outbox jobs (${outbox.length})`} />
            <div className="divide-y divide-[var(--color-rule)] p-3 text-[11px]">
              {outbox.length === 0 && (
                <div className="py-3 text-center text-[var(--color-muted)]">
                  No Sethu jobs queued.
                </div>
              )}
              {outbox.map((j) => {
                const view = outboxPhaseView(j);
                const JobIcon = JOB_ICON[j.jobType] ?? CONCEPT_ICON.asset;
                const PhaseIcon = PHASE_ICON[view.phase] ?? CONCEPT_ICON.asset;
                return (
                  <div key={j.id} className="py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 font-bold">
                        <JobIcon
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{j.jobType}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <PhaseIcon className="h-3 w-3" aria-hidden="true" />
                        <StatusBadge label={view.label} tone={view.tone} mono showIcon={false} />
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[var(--color-muted)]">
                      {view.detail}
                    </div>
                    {view.retryHint && (
                      <div
                        className="mt-0.5 truncate text-[10px]"
                        style={{ color: "var(--tone-danger-fg)" }}
                      >
                        {view.retryHint}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}

const CREDENTIAL_STATUS_ORDER = ["QUEUED", "ISSUING", "ACTIVE", "SUSPENDED", "REVOKED", "FAILED"];

/** Credentials by status. Unknown statuses are appended rather than dropped. */
function CredentialStatusChart({ credentials }: { credentials: CredentialRow[] }) {
  const counts = new Map<string, number>();
  for (const c of credentials) counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
  const keys = [
    ...CREDENTIAL_STATUS_ORDER.filter((k) => counts.has(k) || ["QUEUED", "ACTIVE", "SUSPENDED", "REVOKED"].includes(k)),
    ...Array.from(counts.keys()).filter((k) => !CREDENTIAL_STATUS_ORDER.includes(k)),
  ];
  const data = keys.map((k) => ({ key: k, label: humanize(k), value: counts.get(k) ?? 0 }));
  return (
    <ChartFigure
      title="Credentials by status"
      subtitle="Milestone credentials for samples you can see"
      summary={`${credentials.length} credentials. ${data.map((d) => `${d.label} ${d.value}`).join(", ")}.`}
      table={{ columns: ["Status", "Credentials"], rows: data.map((d) => [d.label, d.value]) }}
    >
      <BarList data={data} />
    </ChartFigure>
  );
}
