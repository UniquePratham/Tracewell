"use client";

import React from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

export interface LineageNodeItem {
  id: string;
  sampleCode: string;
  category: string;
  currentStage: string;
  verificationStatus: string;
  sealIntact: boolean;
  orgCode: string | null;
  aliquotLabel: string | null;
}

export interface LineageEdgeItem {
  id: string;
  source: string;
  target: string;
  label: string;
}

export function CustodyLineageGraph({
  nodesData,
  edgesData,
}: {
  nodesData: LineageNodeItem[];
  edgesData: LineageEdgeItem[];
}) {
  const depthMap = new Map<string, number>();
  const childByParent = new Map<string, string[]>();
  const hasParent = new Set<string>();

  for (const e of edgesData) {
    hasParent.add(e.target);
    const list = childByParent.get(e.source) ?? [];
    list.push(e.target);
    childByParent.set(e.source, list);
  }

  const roots = nodesData.filter((n) => !hasParent.has(n.id));
  const queue = roots.map((r) => ({ id: r.id, depth: 0 }));
  while (queue.length > 0) {
    const item = queue.shift()!;
    depthMap.set(item.id, item.depth);
    for (const c of childByParent.get(item.id) ?? []) {
      queue.push({ id: c, depth: item.depth + 1 });
    }
  }

  const rowByDepth = new Map<number, number>();
  const nodes: Node[] = nodesData.map((n) => {
    const depth = depthMap.get(n.id) ?? 0;
    const row = rowByDepth.get(depth) ?? 0;
    rowByDepth.set(depth, row + 1);

    return {
      id: n.id,
      position: { x: depth * 280 + 20, y: row * 120 + 20 },
      data: {
        label: (
          <div className="min-w-[200px] text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[var(--color-ink)]">
                {n.sampleCode}
              </span>
              <span className="border border-[var(--color-ink-rule)] bg-[var(--color-paper-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-ink)]">
                {n.currentStage}
              </span>
            </div>
            {n.aliquotLabel && (
              <div className="mt-1 text-[11px] font-bold text-[var(--color-accent)]">
                {n.aliquotLabel}
              </div>
            )}
            <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--color-muted)]">
              <span>Org: {n.orgCode ?? "Unassigned"}</span>
              <span>{n.sealIntact ? "Seal intact" : "SEAL ALERT"}</span>
            </div>
          </div>
        ),
      },
      style: {
        border: n.sealIntact
          ? "2px solid var(--color-ink-rule)"
          : "2px solid var(--tone-danger-border)",
        background: "var(--color-paper-3)",
        borderRadius: "0px",
        padding: "8px 10px",
      },
    };
  });

  const edges: Edge[] = edgesData.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.label,
    animated: false,
    style: { stroke: "var(--color-accent)", strokeWidth: 2 },
    labelStyle: { fontSize: 10, fill: "var(--color-ink)", fontWeight: 700 },
  }));

  return (
    <div className="h-[360px] w-full border-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-2)]">
      <ReactFlow nodes={nodes} edges={edges} fitView>
        <Background gap={16} />
        <Controls />
        <MiniMap nodeStrokeWidth={2} />
      </ReactFlow>
    </div>
  );
}
