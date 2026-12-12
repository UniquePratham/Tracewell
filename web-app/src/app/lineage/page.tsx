"use client";

import { friendlyError } from "@/lib/friendly-error";
import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import {
  CustodyLineageGraph,
  type LineageEdgeItem,
  type LineageNodeItem,
} from "@/components/graphs/custody-lineage-graph";
import { Button, INPUT_CLASS, Panel, PanelHeader } from "@/components/ui/primitives";

export default function LineageExplorerPage() {
  // Start empty: a hardcoded sample code fires a 404 on every visit and shows a
  // console error before the operator has chosen anything.
  const [sampleRef, setSampleRef] = useState("");
  const [graph, setGraph] = useState<{
    nodes: LineageNodeItem[];
    edges: LineageEdgeItem[];
  } | null>(null);
  const [aliquotA, setAliquotA] = useState("Aliquot A: CBC");
  const [aliquotB, setAliquotB] = useState("Aliquot B: Biochemistry");
  const [aliquotC, setAliquotC] = useState("Aliquot C: DNA Analysis");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(
    null
  );

  async function loadGraph(code = sampleRef) {
    const res = await fetch(`/api/samples/${encodeURIComponent(code)}/lineage`);
    if (res.ok) {
      setGraph(await res.json());
      setMsg(null);
    } else {
      const d = await res.json().catch(() => ({}));
      setMsg({ tone: "err", text: friendlyError(res.status, d.error, "Sample not found") });
    }
  }

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const initial = urlParams.get("sample");
    if (initial) {
      setSampleRef(initial);
      void loadGraph(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSplit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const aliquots = [
      { aliquotLabel: aliquotA, purpose: "Hematology CBC" },
      { aliquotLabel: aliquotB, purpose: "Clinical Biochemistry" },
      { aliquotLabel: aliquotC, purpose: "DNA Extraction & PCR" },
    ].filter((a) => a.aliquotLabel.trim().length > 0);

    const res = await fetch(
      `/api/samples/${encodeURIComponent(sampleRef)}/aliquots`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aliquots }),
      }
    );
    const d = await res.json();
    if (!res.ok) {
      setMsg({
        tone: "err",
        text: d.rule ? `${d.rule.whatWentWrong ?? d.error} ${d.rule.howToResolve}` : friendlyError(res.status, d.error),
      });
    } else {
      setMsg({
        tone: "ok",
        text: `Created ${d.children.length} independent child aliquot samples`,
      });
    }
    await loadGraph(sampleRef);
  }

  return (
    <AppShell
      title="Sample lineage explorer"
      subtitle="Parent-child aliquot tracking with Error 10 (Lineage Inconsistency) enforcement"
    >
      <div className="space-y-4">
        <Panel>
          <PanelHeader title="Inspect lineage tree" />
          <div className="flex flex-wrap items-end gap-2 p-4">
            <div className="w-64">
              <label htmlFor="lineage-sample-code" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Sample code
              </label>
              <input
                id="lineage-sample-code"
                type="text"
                value={sampleRef}
                onChange={(e) => setSampleRef(e.target.value)}
                placeholder="Sample code, e.g. AUDIT-DEMO-20261204-A"
                className={INPUT_CLASS}
              />
            </div>
            <Button
              type="button"
              onClick={() => void loadGraph(sampleRef)}
              disabled={!sampleRef.trim()}
            >
              Load lineage graph
            </Button>
          </div>
        </Panel>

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
            className="border-2 px-4 py-2.5 text-xs"
          >
            {msg.text}
          </div>
        )}

        {graph && (
          <Panel>
            <PanelHeader title="Interactive lineage graph" />
            <div className="p-4">
              <CustodyLineageGraph
                nodesData={graph.nodes}
                edgesData={graph.edges}
              />
            </div>
          </Panel>
        )}

        <Panel>
          <PanelHeader
            title="Divide parent sample into aliquots"
            subtitle="Requires parent sample in COLLECTED, RECEIVED, VERIFIED, or PROCESSING stage with intact seal"
          />
          <form onSubmit={handleSplit} className="grid gap-3 p-4 sm:grid-cols-3">
            <div>
              <label htmlFor="aliquot-a" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Aliquot A label
              </label>
              <input
                id="aliquot-a"
                type="text"
                value={aliquotA}
                onChange={(e) => setAliquotA(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="aliquot-b" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Aliquot B label
              </label>
              <input
                id="aliquot-b"
                type="text"
                value={aliquotB}
                onChange={(e) => setAliquotB(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="aliquot-c" className="mb-1 block text-xs font-medium text-[var(--color-ink-2)]">
                Aliquot C label
              </label>
              <input
                id="aliquot-c"
                type="text"
                value={aliquotC}
                onChange={(e) => setAliquotC(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit">Create child aliquots</Button>
            </div>
          </form>
        </Panel>
      </div>
    </AppShell>
  );
}
