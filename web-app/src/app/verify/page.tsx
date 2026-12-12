"use client";

import { ThemeToggle } from "@/components/theme-toggle";
import { friendlyError, friendlyThrown } from "@/lib/friendly-error";
import { ErrorNote, type ErrorInfo } from "@/components/ui/error-note";
import { m } from "motion/react";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  LayoutDashboard,
  LogIn,
  LogOut,
  QrCode,
  X,
} from "lucide-react";
import { QrScannerPanel } from "@/components/qr/qr-scanner-panel";
import { TracewellLockup } from "@/components/brand/tracewell-mark";
import { LiquidLens } from "@/components/brand/liquid-lens";
import { CopyButton } from "@/components/ui/copy-button";
import {
  signOutToLogin,
  loadSession,
  type UserSession,
} from "@/components/app-shell";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";

interface PublicTwinResponse {
  twin: {
    identity: {
      sampleCode: string;
      category: string;
      sampleTypeName: string;
      qrToken: string;
      parentSampleCode: string | null;
    };
    currentState: {
      currentStage: string;
      currentOrganisation: { code: string; name: string } | null;
      sealIntact: boolean;
      verificationStatus: string;
      openIncidentCount: number;
    };
    chainVerification: { valid: boolean; checkedCount: number };
    custodySummary: Array<{
      sequenceNumber: number;
      eventType: string;
      fromOrg: string | null;
      toOrg: string | null;
      timestamp: string;
      currentEventHash: string;
    }>;
    evidenceHashes: Array<{
      id: string;
      evidenceType: string;
      title: string;
      sha256: string;
      sethuMediaHash: string;
      isSimulated: boolean;
    }>;
    trust: {
      collectionOrgDid: string | null;
      currentOrgDid: string | null;
      sethuAsset: {
        sethuAssetId: string;
        creatorDid: string;
        currentOwnerDid: string;
        metadataHash: string;
        mediaHash: string;
        syncStatus: string;
      } | null;
      credentials: Array<{
        id: string;
        sethuCredentialId: string | null;
        milestoneType: string;
        schemaId: string;
        issuerDid: string;
        status: string;
      }>;
      verificationReports: Array<{
        id: string;
        nonce: string;
        audience: string;
        valid: boolean;
        checksJson: Record<string, unknown>;
        verifiedAt: string;
      }>;
    };
  };
  sethuLive: {
    available: boolean;
    asset?: { current_owner_id?: string; owner_did?: string };
    history?: unknown;
    proofBundle?: unknown;
    error?: string;
  } | null;
}

/**
 * The portal is public, but an operator who is signed in should still see
 * their account and be able to sign out or return to the console.
 */
function useAccount() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadSession().then((session) => {
      if (cancelled) return;
      setUser(session);
      setResolved(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function signOut() {
    setUser(null);
    await signOutToLogin();
  }

  return { user, resolved, signOut };
}

export default function PublicVerificationPortalPage() {
  const account = useAccount();
  const [refInput, setRefInput] = useState("");
  const [data, setData] = useState<PublicTwinResponse | null>(null);
  const [verifyResult, setVerifyResult] = useState<Record<string, unknown> | null>(
    null
  );
  const [error, setError] = useState<ErrorInfo | null>(null);

  async function lookupRef(raw: string) {
    setError(null);
    setVerifyResult(null);
    const ref = raw.trim();
    if (!ref) {
      setData(null);
      setError({ text: "Paste the QR token from the label (it starts with twq_), or scan the label above." });
      return;
    }
    try {
      const res = await fetch(`/api/verify?ref=${encodeURIComponent(ref)}`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setData(null);
        setError({
          text: friendlyError(res.status, d.error, "We couldn't find a proof record for that code."),
          detail: d.error ? `HTTP ${res.status}: ${d.error}` : `HTTP ${res.status}`,
        });
        return;
      }
      setData(d);
    } catch (e) {
      setData(null);
      setError({ text: friendlyThrown(e), detail: e instanceof Error ? e.message : undefined });
    }
  }

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (token) {
      setRefInput(token);
      void lookupRef(token);
    }
  }, []);

  async function handleVerifyCredential(credentialId: string) {
    setError(null);
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credentialId,
        audience: "tracewell.public.verifier",
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError({
        text: friendlyError(res.status, d.error, "We couldn't verify this credential right now. Try again in a minute."),
        detail: d.error ? `HTTP ${res.status}: ${d.error}` : `HTTP ${res.status}`,
      });
      return;
    }
    setVerifyResult(d);
    if (data?.twin.identity.sampleCode) {
      await lookupRef(data.twin.identity.sampleCode);
    }
  }

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-[var(--color-paper)] text-[var(--color-ink)]">
      {/* Left rail — fixed, never scrolls. */}
      <aside className="hidden h-full w-64 shrink-0 flex-col border-r-2 border-[var(--color-ink-rule)] bg-[var(--color-rail-bg)] text-[var(--color-rail-fg)] lg:flex">
        <div className="shrink-0 border-b-2 border-[var(--color-ink-rule)] px-4 py-3.5">
          <Link href="/" aria-label="TRACEWELL home">
            <TracewellLockup
              size={30}
             
              subtitle="Independent Verification"
            />
          </Link>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
          <div>
            <div className="px-2 pb-1 text-[11px] font-medium text-[var(--color-rail-muted)]">
              This portal
            </div>
            <div className="space-y-0.5">
              <span className="flex items-center gap-2.5 bg-[var(--color-rail-active-bg)] px-2.5 py-1.5 text-xs font-bold text-[var(--color-rail-active-fg)]">
                <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Verify a sample
              </span>
            </div>
          </div>

          <div>
            <div className="px-2 pb-1 text-[11px] font-medium text-[var(--color-rail-muted)]">
              What is disclosed
            </div>
            <ul className="space-y-1.5 px-2.5 text-[11px] leading-4 text-[var(--color-ink-2)]">
              <li className="flex gap-1.5">
                <Check className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                Custody events and stage
              </li>
              <li className="flex gap-1.5">
                <Check className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                SHA-256 evidence digests
              </li>
              <li className="flex gap-1.5">
                <Check className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                Sethu asset and credentials
              </li>
              <li className="flex gap-1.5 text-[var(--color-rail-muted)]">
                <X className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                No private sample data
              </li>
              <li className="flex gap-1.5 text-[var(--color-rail-muted)]">
                <X className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                No operator identities
              </li>
            </ul>
          </div>
        </div>

        <div className="shrink-0 border-t-2 border-[var(--color-ink-rule)] p-3">
          {account.user ? (
            <div className="space-y-2">
              <div className="border border-[var(--color-ink-rule)] px-2.5 py-2">
                <div className="truncate text-xs font-bold">
                  {account.user.name}
                </div>
                <div className="truncate text-[11px] text-[var(--color-rail-muted)]">
                  {account.user.role} ({account.user.organisationCode})
                </div>
              </div>
              <Link
                href="/dashboard"
                className="wayfind-btn flex w-full items-center justify-center gap-1.5 border border-[var(--color-ink-rule)] px-2 py-1.5 text-xs hover:bg-[var(--color-rail-hover)]"
              >
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                Back to console
              </Link>
              <button
                type="button"
                onClick={() => void account.signOut()}
                className="wayfind-btn flex w-full items-center justify-center gap-1.5 border border-[var(--color-ink-rule)] px-2 py-1.5 text-xs hover:bg-[var(--color-rail-hover)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : account.resolved ? (
            <Link
              href="/login?next=%2Fverify"
              className="wayfind-btn flex w-full items-center justify-center gap-1.5 border border-[var(--color-ink-rule)] px-2 py-1.5 text-xs hover:bg-[var(--color-rail-hover)]"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Operator sign in
            </Link>
          ) : (
            <div className="h-[30px]" aria-hidden="true" />
          )}
        </div>
      </aside>

      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        {/* Compact header for small screens, where the rail is hidden. */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] px-4 py-3 lg:hidden">
          <Link href="/" aria-label="TRACEWELL home">
            <TracewellLockup size={28} subtitle="Independent Verification" />
          </Link>
          <div className="flex min-w-0 items-center gap-2">
          <ThemeToggle />
          {account.user ? (
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href="/dashboard"
                className="truncate text-xs font-bold underline-offset-2 hover:underline"
                title="Back to console"
              >
                {account.user.name}
              </Link>
              <button
                type="button"
                onClick={() => void account.signOut()}
                className="wayfind-btn flex shrink-0 items-center gap-1 border-2 border-[var(--color-ink-rule)] px-3 py-1 text-xs font-bold hover:bg-[var(--color-paper-2)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : account.resolved ? (
            <Link
              href="/login?next=%2Fverify"
              className="wayfind-btn border-2 border-[var(--color-ink-rule)] px-3 py-1 text-xs font-bold hover:bg-[var(--color-paper-2)]"
            >
              Sign in
            </Link>
          ) : null}
          </div>
        </header>

        <main className="relative min-h-0 flex-1 overflow-y-auto">
          <div className="absolute right-6 top-3 z-20 hidden lg:block">
            <ThemeToggle />
          </div>
          <div className="mx-auto w-full max-w-[1100px] space-y-4 p-4 lg:p-6">
            <section className="relative isolate overflow-hidden border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-4 py-6 sm:px-6">
              <div aria-hidden="true" className="tw-hero-wash pointer-events-none absolute inset-0 -z-10" />
              <LiquidLens at={{ x: 0.88, y: 0.5 }} size={112} />
              <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                <h1 className="text-2xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--color-ink)] sm:text-3xl">
                  Verify a sample
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--color-ink-2)]">
                  Scan the QR label, upload a photo or PDF of it, or paste its token. No account needed.
                </p>
                <ul className="mt-4 flex flex-wrap gap-2 text-[11px] font-bold text-[var(--color-ink-2)]" aria-label="What is checked">
                  {["Event hash chain", "Evidence SHA-256 digests", "Sethu asset and credentials"].map((t) => (
                    <li key={t} className="flex items-center gap-1.5 border-2 border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2.5 py-1">
                      <span aria-hidden="true" className="h-1.5 w-1.5 bg-[var(--color-accent)]" />
                      {t}
                    </li>
                  ))}
                </ul>
              </m.div>
            </section>
            <Panel>
              <PanelHeader
                title="Look up a proof record"
                subtitle="Only non-confidential custody metadata, SHA-256 digests and Sethu proofs are disclosed"
              />
              <div className="space-y-3 p-4">
                <QrScannerPanel
                  placeholder="Scan or paste the sample QR token (twq_...)"
                  onDetected={(val) => {
                    setRefInput(val);
                    void lookupRef(val);
                  }}
                />
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-72">
                    <label htmlFor="public-ref-input" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                      Opaque QR token
                    </label>
                    <input
                      id="public-ref-input"
                      type="text"
                      value={refInput}
                      onChange={(e) => setRefInput(e.target.value)}
                      placeholder="twq_..."
                      className={INPUT_CLASS}
                    />
                  </div>
                  <Button type="button" onClick={() => void lookupRef(refInput)}>
                    Lookup proof record
                  </Button>
                </div>
              </div>
            </Panel>

            {error && <ErrorNote error={error} />}

            {verifyResult && (
              <Panel>
                <PanelHeader
                  title="Live Sethu verification result (single-use nonce)"
                  action={
                    <StatusBadge
                      label={
                        (verifyResult.report as { valid?: boolean })?.valid
                          ? "VALID"
                          : "INVALID / REVOKED"
                      }
                      tone={
                        (verifyResult.report as { valid?: boolean })?.valid
                          ? "success"
                          : "danger"
                      }
                      mono
                    />
                  }
                />
                <pre className="wayfind-plate overflow-x-auto p-4 text-[11px]">
                  {JSON.stringify(verifyResult, null, 2)}
                </pre>
              </Panel>
            )}

            {data && (
              <m.div
                key={data.twin.identity.sampleCode}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0"
              >
                <Panel className="lg:col-span-6">
                  <PanelHeader
                    title={`Authorised identity: ${data.twin.identity.sampleCode}`}
                    action={
                      <StatusBadge
                        label={data.twin.currentState.verificationStatus}
                        tone={toneForStatus(data.twin.currentState.verificationStatus)}
                        mono
                      />
                    }
                  />
                  <div className="space-y-2 p-4 text-xs">
                    <div>
                      Category: {data.twin.identity.category} ({data.twin.identity.sampleTypeName})
                    </div>
                    <div>Stage: {data.twin.currentState.currentStage}</div>
                    <div>
                      Custodian org: {data.twin.currentState.currentOrganisation?.code ?? "Unassigned"}
                    </div>
                    <div className="flex items-center gap-2">
                      <span>App event hash chain:</span>
                      <StatusBadge
                        label={
                          data.twin.chainVerification.valid
                            ? `VERIFIED (${data.twin.chainVerification.checkedCount})`
                            : "BROKEN"
                        }
                        tone={data.twin.chainVerification.valid ? "success" : "danger"}
                        mono
                      />
                    </div>
                    <div className="pt-2 text-[11px] text-[var(--color-muted)]">
                      Digital hashes verify record integrity after capture; they do not
                      independently prove physical authenticity without physical inspection.
                    </div>
                  </div>
                </Panel>

                <Panel className="lg:col-span-6">
                  <PanelHeader title="Sethu asset and verifiable credentials" />
                  <div className="space-y-3 p-4 text-xs">
                    {data.twin.trust.sethuAsset && (
                      <div className="border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] p-2.5 text-[11px]">
                        <div className="font-bold">Asset: {data.twin.trust.sethuAsset.sethuAssetId}</div>
                        {(() => {
                          const holder =
                            data.sethuLive?.asset?.current_owner_id ??
                            data.sethuLive?.asset?.owner_did ??
                            data.twin.trust.sethuAsset.currentOwnerDid;
                          return (
                            <div className="flex min-w-0 items-center gap-2">
                              <div className="min-w-0 flex-1 truncate">
                                Current holder DID: {holder}
                                {data.sethuLive?.asset?.current_owner_id ? " (live from Sethu)" : " (last synced)"}
                              </div>
                              {holder && <CopyButton value={holder} label="current holder DID" />}
                            </div>
                          );
                        })()}
                        <div>
                          Live chain query:{" "}
                          {data.sethuLive?.available
                            ? "Verified from Sethu API"
                            : data.sethuLive?.error ?? "Unavailable"}
                        </div>
                      </div>
                    )}

                    {data.twin.trust.credentials.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-2 border-[var(--color-rule)] p-2.5"
                      >
                        <div>
                          <div className="font-bold">{c.milestoneType}</div>
                          <div className="text-[10px] text-[var(--color-muted)]">
                            {c.sethuCredentialId ?? "(pending)"}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge label={c.status} tone={toneForStatus(c.status)} mono />
                          {c.sethuCredentialId && (
                            <Button
                              type="button"
                              onClick={() => void handleVerifyCredential(c.id)}
                            >
                              Verify live
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}

                    {data.twin.trust.verificationReports.length > 0 && (
                      <div className="border-t-2 border-[var(--color-rule)] pt-2">
                        <div className="mb-1 text-[11px] font-bold text-[var(--color-ink)]">
                          Preserved historical verification reports
                        </div>
                        {data.twin.trust.verificationReports.map((rep) => (
                          <div
                            key={rep.id}
                            className="flex items-center justify-between py-1 text-[10px] text-[var(--color-muted)]"
                          >
                            <span>
                              {new Date(rep.verifiedAt).toLocaleString()} (nonce {rep.nonce})
                            </span>
                            <StatusBadge
                              label={rep.valid ? "VALID_AT_TIME" : "INVALID"}
                              tone={rep.valid ? "success" : "danger"}
                              mono
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Panel>

                <Panel className="lg:col-span-12">
                  <PanelHeader title="Evidence SHA-256 digests and custody sequence" />
                  <div className="grid gap-4 p-4 lg:grid-cols-2">
                    <div className="space-y-1.5 text-xs">
                      <div className="font-bold text-[var(--color-ink)]">Custody events</div>
                      {data.twin.custodySummary.map((e) => (
                        <div
                          key={e.sequenceNumber}
                          className="border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-2.5 py-1.5 text-[11px]"
                        >
                          #{e.sequenceNumber} {e.eventType} ({e.fromOrg ?? "—"} to {e.toOrg ?? "—"})
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="font-bold text-[var(--color-ink)]">Evidence SHA-256 digests</div>
                      {data.twin.evidenceHashes.map((ev) => (
                        <div
                          key={ev.id}
                          className="border border-[var(--color-rule)] bg-[var(--color-paper-2)] px-2.5 py-1.5 text-[11px]"
                        >
                          <div>
                            {ev.title} ({ev.evidenceType})
                          </div>
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="min-w-0 flex-1 truncate font-mono text-[10px] text-[var(--color-muted)]">
                              {ev.sethuMediaHash}
                            </div>
                            {ev.sethuMediaHash && (
                              <CopyButton value={ev.sethuMediaHash} label={`SHA-256 of ${ev.title}`} />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </Panel>
              </m.div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
