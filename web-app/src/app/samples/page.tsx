"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  SkeletonRows,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";
import {
  RegisterSampleDialog,
  useCanRegisterSample,
} from "@/components/samples/register-sample-dialog";
import { LIFECYCLE_STAGES } from "@/lib/custody/lifecycle";

interface SampleRow {
  id: string;
  sampleCode: string;
  category: string;
  currentStage: string;
  verificationStatus: string;
  sealId: string | null;
  sealIntact: boolean;
  sampleType: { code: string; name: string };
  collectionOrg: { code: string; name: string };
  currentOrg: { code: string; name: string } | null;
  sethuAsset: { sethuAssetId: string; syncStatus: string } | null;
  _count: { incidents: number; evidence: number; credentials: number };
}

const CATEGORIES: Array<{ value: string; label: string }> = [
  { value: "HEALTHCARE", label: "Healthcare" },
  { value: "ENVIRONMENTAL", label: "Environmental" },
  { value: "FOOD_SAFETY", label: "Food Safety" },
  { value: "PHARMACEUTICALS", label: "Pharmaceuticals" },
  { value: "FORENSICS", label: "Forensics" },
];

function stageLabel(stage: string) {
  return stage
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function SampleRegistryPage() {
  // useSearchParams needs a Suspense boundary for the static build.
  return (
    <Suspense fallback={null}>
      <SampleRegistry />
    </Suspense>
  );
}

function SampleRegistry() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const canRegister = useCanRegisterSample();
  const [samples, setSamples] = useState<SampleRow[]>([]);
  const [category, setCategory] = useState("");
  const [stage, setStage] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  // Each request gets a number; only the latest one may update the table.
  const requestSeq = useRef(0);

  const filtersActive = !!(category || stage || query.trim());

  const loadSamples = useCallback(
    async (cat: string, stg: string, q: string) => {
      const seq = ++requestSeq.current;
      setLoading(true);
      const params = new URLSearchParams();
      if (cat) params.set("category", cat);
      if (stg) params.set("stage", stg);
      if (q.trim()) params.set("q", q.trim());
      try {
        const res = await fetch(`/api/samples?${params.toString()}`);
        const d = await res.json().catch(() => ({}));
        if (seq !== requestSeq.current) return;
        if (!res.ok) {
          setError(friendlyError(res.status, d.error, "Failed to load samples"));
          setSamples([]);
        } else {
          setSamples(d.samples ?? []);
          setError(null);
        }
      } catch {
        if (seq !== requestSeq.current) return;
        setError("Network error while loading samples");
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    },
    []
  );

  // Debounce typing in the search box.
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    void loadSamples(category, stage, debouncedQuery);
  }, [category, stage, debouncedQuery, loadSamples]);

  // /samples/new and the sidebar entry land here with ?new=1.
  useEffect(() => {
    if (searchParams.get("new") === "1" && canRegister) setRegisterOpen(true);
  }, [searchParams, canRegister]);

  function closeRegister() {
    setRegisterOpen(false);
    if (searchParams.get("new")) router.replace("/samples", { scroll: false });
  }

  function applyNow(e: React.FormEvent) {
    e.preventDefault();
    setDebouncedQuery(query);
    void loadSamples(category, stage, query);
  }

  function clearFilters() {
    setCategory("");
    setStage("");
    setQuery("");
    setDebouncedQuery("");
  }

  return (
    <AppShell
      title="Sample registry"
      subtitle="Universal multi-category sample directory across authorised organisations"
    >
      <Panel>
        <PanelHeader
          title="Registered samples"
          subtitle="Select any sample ID to inspect its Digital Evidence Twin"
          action={
            canRegister ? (
              <Button type="button" onClick={() => setRegisterOpen(true)}>
                Register new sample
              </Button>
            ) : undefined
          }
        />

        <form
          role="search"
          onSubmit={applyNow}
          className="flex flex-wrap items-center gap-2 border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-4 py-2.5"
        >
          <label htmlFor="registry-search" className="sr-only">
            Search sample ID or seal ID
          </label>
          <input
            id="registry-search"
            type="search"
            placeholder="Search Sample ID or Seal ID..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={`${INPUT_CLASS} max-w-xs`}
          />
          <label htmlFor="registry-category" className="sr-only">
            Filter by sample category
          </label>
          <select
            id="registry-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={`${INPUT_CLASS} w-auto`}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <label htmlFor="registry-stage" className="sr-only">
            Filter by lifecycle stage
          </label>
          <select
            id="registry-stage"
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className={`${INPUT_CLASS} w-auto`}
          >
            <option value="">All stages</option>
            {LIFECYCLE_STAGES.map((s) => (
              <option key={s} value={s}>
                {stageLabel(s)}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="secondary"
            onClick={clearFilters}
            disabled={!filtersActive}
          >
            Clear filters
          </Button>
          <span
            className="ml-auto text-[11px] text-[var(--color-muted)] tabular-nums"
            aria-live="polite"
          >
            {loading
              ? "Loading…"
              : `${samples.length} ${samples.length === 1 ? "sample" : "samples"}`}
          </span>
        </form>

        {error && (
          <div
            role="alert"
            style={{
              backgroundColor: "var(--tone-warning-bg)",
              borderColor: "var(--tone-warning-border)",
              color: "var(--tone-warning-fg)",
            }}
            className="m-4 border-2 p-3 text-xs"
          >
            {error}
          </div>
        )}

        {loading ? (
          <SkeletonRows rows={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] text-[11px] font-medium text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-2">Sample ID</th>
                  <th className="px-4 py-2">Category &amp; type</th>
                  <th className="px-4 py-2">Stage</th>
                  <th className="px-4 py-2">Current org</th>
                  <th className="px-4 py-2">Seal</th>
                  <th className="px-4 py-2">Sethu asset</th>
                  <th className="px-4 py-2">Records</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-rule)]">
                {samples.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[var(--color-muted)]">
                      {filtersActive ? (
                        <>
                          No samples match these filters.{" "}
                          <button
                            type="button"
                            onClick={clearFilters}
                            className="font-bold text-[var(--color-accent)] hover:underline"
                          >
                            Clear filters
                          </button>
                        </>
                      ) : (
                        "No samples registered yet."
                      )}
                    </td>
                  </tr>
                ) : (
                  samples.map((s) => (
                    <tr key={s.id} className="hover:bg-[var(--color-paper-2)]">
                      <td className="px-4 py-2.5 font-bold text-[var(--color-accent)]">
                        <Link href={`/samples/${encodeURIComponent(s.sampleCode)}`} className="hover:underline">
                          {s.sampleCode}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[var(--color-ink)]">
                          {s.sampleType.name}
                        </div>
                        <div className="text-[11px] text-[var(--color-muted)]">
                          {s.category}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge label={s.currentStage} tone={toneForStatus(s.currentStage)} mono />
                      </td>
                      <td className="px-4 py-2.5 text-[var(--color-ink-2)]">
                        {s.currentOrg?.code ?? s.collectionOrg.code}
                      </td>
                      <td className="px-4 py-2.5 text-[11px]">
                        <span className="mr-2">{s.sealId ?? "Unsealed"}</span>
                        {!s.sealIntact && <StatusBadge label="BROKEN" tone="danger" />}
                      </td>
                      <td className="px-4 py-2.5">
                        {s.sethuAsset ? (
                          <StatusBadge
                            label={s.sethuAsset.syncStatus}
                            tone={toneForStatus(s.sethuAsset.syncStatus)}
                            mono
                          />
                        ) : (
                          <span className="text-[var(--color-muted)]">Not registered</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-[var(--color-ink-2)] tabular-nums">
                        <div className="flex flex-wrap gap-2">
                          <span>{s._count.evidence} ev</span>
                          <span>{s._count.credentials} vc</span>
                          <span
                            style={
                              s._count.incidents > 0
                                ? { color: "var(--tone-danger-fg)", fontWeight: 700 }
                                : undefined
                            }
                          >
                            {s._count.incidents} inc
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <RegisterSampleDialog
        open={registerOpen}
        onClose={closeRegister}
        onRegistered={(sample) => {
          setRegisterOpen(false);
          void loadSamples(category, stage, query);
          router.push(`/samples/${encodeURIComponent(sample.sampleCode)}`);
        }}
      />
    </AppShell>
  );
}
