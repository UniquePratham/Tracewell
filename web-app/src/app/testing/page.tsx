"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import {
  Button,
  INPUT_CLASS,
  Panel,
  PanelHeader,
  StatusBadge,
  toneForStatus,
} from "@/components/ui/primitives";

interface TestRecordRow {
  id: string;
  testName: string;
  methodCode: string | null;
  resultSummary: string;
  status: string;
  completedAt: string | null;
  sample: { sampleCode: string; currentStage: string };
  organisation: { code: string };
  performedBy: { name: string };
}

export default function TestingResultsPage() {
  const [records, setRecords] = useState<TestRecordRow[]>([]);
  const [samples, setSamples] = useState<Array<{ id: string; sampleCode: string; currentStage: string }>>([]);
  const [sampleId, setSampleId] = useState("");
  const [testName, setTestName] = useState("Complete Blood Count (CBC) & Viral Assay");
  const [methodCode, setMethodCode] = useState("ISO-15189-CBC");
  const [resultSummary, setResultSummary] = useState("Parameters within reference limits; QC passed.");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function loadAll() {
    const [tRes, sRes] = await Promise.all([
      fetch("/api/tests"),
      fetch("/api/samples"),
    ]);
    if (tRes.ok) {
      const td = await tRes.json();
      setRecords(td.records ?? []);
    }
    if (sRes.ok) {
      const sd = await sRes.json();
      setSamples(sd.samples ?? []);
      if (!sampleId && sd.samples?.[0]) setSampleId(sd.samples[0].id);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/tests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sampleId,
        testName,
        methodCode,
        resultSummary,
        advanceToTested: true,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg({
        tone: "err",
        text: d.rule ? `${d.rule.whatWentWrong ?? d.error} ${d.rule.howToResolve}` : friendlyError(res.status, d.error),
      });
    } else {
      setMsg({ tone: "ok", text: "Test record saved and verified." });
    }
    await loadAll();
  }

  return (
    <AppShell
      title="Laboratory testing and results"
      subtitle="Record assay results and enforce calibration and test-report evidence gates"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 [&>*]:min-w-0">
        <Panel className="lg:col-span-5">
          <PanelHeader title="Record test result" />
          <form onSubmit={handleSubmit} className="space-y-3 p-4 text-xs">
            {msg && (
              <div
                role="status"
                style={{
                  backgroundColor:
                    msg.tone === "err" ? "var(--tone-danger-bg)" : "var(--tone-success-bg)",
                  borderColor:
                    msg.tone === "err" ? "var(--tone-danger-border)" : "var(--tone-success-border)",
                  color:
                    msg.tone === "err" ? "var(--tone-danger-fg)" : "var(--tone-success-fg)",
                }}
                className="border-2 p-2.5"
              >
                {msg.text}
              </div>
            )}
            <div>
              <label htmlFor="test-sample" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                Sample
              </label>
              <select
                id="test-sample"
                value={sampleId}
                onChange={(e) => setSampleId(e.target.value)}
                className={INPUT_CLASS}
              >
                {samples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.sampleCode} ({s.currentStage})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="test-name" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                Test name
              </label>
              <input
                id="test-name"
                type="text"
                required
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="test-method" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                Method code
              </label>
              <input
                id="test-method"
                type="text"
                value={methodCode}
                onChange={(e) => setMethodCode(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="test-summary" className="mb-1 block font-medium text-[var(--color-ink-2)]">
                Result summary
              </label>
              <textarea
                id="test-summary"
                rows={3}
                required
                value={resultSummary}
                onChange={(e) => setResultSummary(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <Button type="submit">Record test result</Button>
          </form>
        </Panel>

        <Panel className="lg:col-span-7">
          <PanelHeader title={`Completed test records (${records.length})`} />
          <div className="divide-y divide-[var(--color-rule)]">
            {records.map((r) => (
              <div key={r.id} className="space-y-1 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/samples/${encodeURIComponent(r.sample.sampleCode)}`}
                    className="font-bold text-[var(--color-accent)] hover:underline"
                  >
                    {r.sample.sampleCode} — {r.testName}
                  </Link>
                  <StatusBadge label={r.status} tone={toneForStatus(r.status)} mono />
                </div>
                <p className="text-[var(--color-ink-2)]">{r.resultSummary}</p>
                <div className="flex flex-wrap gap-3 text-[11px] text-[var(--color-muted)]">
                  <span>Org: {r.organisation.code}</span>
                  <span>Tech: {r.performedBy.name}</span>
                  <span>Method: {r.methodCode ?? "Unrecorded"}</span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
