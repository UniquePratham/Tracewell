"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { m } from "motion/react";
import type { UserRole } from "@prisma/client";
import { loadSession } from "@/components/app-shell";
import { Button, INPUT_CLASS } from "@/components/ui/primitives";
import { hasPermission } from "@/lib/rbac";

interface SampleTypeItem {
  code: string;
  category: string;
  name: string;
  description: string;
  minTempC: number | null;
  maxTempC: number | null;
}

export interface RegisteredSample {
  sampleCode: string;
}

/**
 * Whether the signed-in operator may register samples. Resolves to false until
 * the session is known so the button never flashes for a role without access.
 */
export function useCanRegisterSample(): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void loadSession().then((session) => {
      if (cancelled) return;
      setAllowed(
        !!session && hasPermission(session.role as UserRole, "sample:register")
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return allowed;
}

const LABEL_CLASS = "mb-1 block text-xs font-medium text-[var(--color-ink-2)]";

/** The registration form itself, usable inline or inside the dialog. */
export function RegisterSampleForm({
  onRegistered,
  autoFocus = false,
}: {
  onRegistered: (sample: RegisteredSample) => void;
  autoFocus?: boolean;
}) {
  const [sampleTypes, setSampleTypes] = useState<SampleTypeItem[]>([]);
  const [sampleCode, setSampleCode] = useState("");
  const [sampleTypeCode, setSampleTypeCode] = useState("HC-BLOOD");
  const [collectionLocation, setCollectionLocation] = useState(
    "Hospital A — Collection Ward 2"
  );
  const [sealId, setSealId] = useState("");
  const [externalReference, setExternalReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [blockedRule, setBlockedRule] = useState<{
    whatWentWrong: string;
    whyBlocked: string;
    howToResolve: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/sample-types")
      .then((r) => (r.ok ? r.json() : { sampleTypes: [] }))
      .then((d) => {
        if (d.sampleTypes?.length) {
          setSampleTypes(d.sampleTypes);
          setSampleTypeCode(d.sampleTypes[0].code);
        }
      })
      .catch(() => null);
  }, []);

  const selectedType = sampleTypes.find((t) => t.code === sampleTypeCode);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBlockedRule(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/samples", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": `reg-${sampleCode || Date.now()}-${sealId}`,
        },
        body: JSON.stringify({
          sampleCode: sampleCode.trim() || undefined,
          sampleTypeCode,
          collectionLocation,
          sealId: sealId.trim() || undefined,
          externalReference: externalReference.trim() || undefined,
          metadata: notes.trim() ? { operationalNotes: notes.trim() } : {},
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(friendlyError(res.status, data.error, "Sample registration blocked"));
        if (data.rule) setBlockedRule(data.rule);
        return;
      }
      onRegistered({ sampleCode: data.sample.sampleCode });
    } catch {
      setError("Network error while registering sample");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4">
      <p className="text-[11px] text-[var(--color-ink-2)]">
        Never enter personal data (names, Aadhaar, phone numbers) — use opaque
        institutional references only.
      </p>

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
          <div className="font-bold">Registration blocked: {error}</div>
          {blockedRule && (
            <>
              <div>Why blocked: {blockedRule.whyBlocked}</div>
              <div>Resolution: {blockedRule.howToResolve}</div>
            </>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sample-type" className={LABEL_CLASS}>
            Sample type and category
          </label>
          <select
            id="sample-type"
            autoFocus={autoFocus}
            value={sampleTypeCode}
            onChange={(e) => setSampleTypeCode(e.target.value)}
            className={INPUT_CLASS}
          >
            {sampleTypes.length === 0 ? (
              <option value="HC-BLOOD">HEALTHCARE — Whole Blood Specimen</option>
            ) : (
              sampleTypes.map((t) => (
                <option key={t.code} value={t.code}>
                  [{t.category}] {t.name} ({t.code})
                </option>
              ))
            )}
          </select>
        </div>
        <div>
          <label htmlFor="sample-code" className={LABEL_CLASS}>
            Sample identifier (optional)
          </label>
          <input
            id="sample-code"
            type="text"
            placeholder="e.g. TW-003"
            value={sampleCode}
            onChange={(e) => setSampleCode(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      {selectedType && (
        <div className="border-2 border-[var(--color-rule)] bg-[var(--color-paper-2)] px-3 py-2 text-[11px] text-[var(--color-ink-2)]">
          <span className="font-bold">Template policy: </span>
          {selectedType.description} Storage window:{" "}
          <span className="tabular-nums">
            {selectedType.minTempC ?? "-"}°C to {selectedType.maxTempC ?? "-"}°C
          </span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="collection-location" className={LABEL_CLASS}>
            Collection location
          </label>
          <input
            id="collection-location"
            type="text"
            value={collectionLocation}
            onChange={(e) => setCollectionLocation(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="seal-id" className={LABEL_CLASS}>
            Tamper seal identifier (optional)
          </label>
          <input
            id="seal-id"
            type="text"
            placeholder="e.g. SEAL-TW-003"
            value={sealId}
            onChange={(e) => setSealId(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label htmlFor="ext-ref" className={LABEL_CLASS}>
          External institutional reference (hashed locally for duplicate checks)
        </label>
        <input
          id="ext-ref"
          type="text"
          placeholder="e.g. HOSP-A-REQ-9910"
          value={externalReference}
          onChange={(e) => setExternalReference(e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <label htmlFor="op-notes" className={LABEL_CLASS}>
          Operational handling notes (non-PII)
        </label>
        <textarea
          id="op-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={INPUT_CLASS}
        />
      </div>

      <Button type="submit" disabled={submitting}>
        {submitting ? "Registering and hashing..." : "Register Digital Evidence Twin"}
      </Button>
    </form>
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal wrapper around the registration form. Focus moves into the dialog on
 * open, is trapped while open, and returns to the trigger on close. Escape and
 * a click on the backdrop close it; the page behind does not scroll.
 */
export function RegisterSampleDialog({
  open,
  onClose,
  onRegistered,
}: {
  open: boolean;
  onClose: () => void;
  onRegistered: (sample: RegisteredSample) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const close = useCallback(() => onClose(), [onClose]);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const items = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);

    // Focus the first field once the dialog is in the DOM.
    const t = window.setTimeout(() => {
      const target =
        dialogRef.current?.querySelector<HTMLElement>("#sample-type") ??
        dialogRef.current;
      target?.focus();
    }, 0);

    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      returnFocusRef.current?.focus?.();
    };
  }, [open, close]);

  if (!open) return null;

  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-3 sm:p-4 sm:pt-16"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <m.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="w-full max-w-2xl border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)] shadow-[var(--shadow-card)] outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-4 py-3">
          <div>
            <h2 id={titleId} className="text-sm font-bold text-[var(--color-ink)]">
              Register new sample
            </h2>
            <p className="text-[11px] text-[var(--color-muted)]">
              Creates a Digital Evidence Twin with duplicate and idempotency checks
            </p>
          </div>
          <button
            type="button"
            aria-label="Close registration dialog"
            onClick={close}
            className="wayfind-btn shrink-0 border-2 border-[var(--color-ink-rule)] p-1 hover:bg-[var(--color-paper-3)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <RegisterSampleForm onRegistered={onRegistered} />
      </m.div>
    </m.div>
  );
}
