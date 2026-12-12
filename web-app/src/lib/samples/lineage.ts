import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateOpaqueToken } from "@/lib/crypto";
import { appendSampleEvent } from "@/lib/custody/events";
import { evaluateLineageConsistency } from "@/lib/errors/rules";
import { recordBlockedIncident } from "@/lib/errors/engine";
import { sampleRefWhere } from "@/lib/sample-code";

export interface AliquotDefinition {
  aliquotLabel: string;
  purpose: string;
  splitVolumeOrPortion?: string;
  sealId?: string;
}

export async function splitSampleIntoAliquots(params: {
  parentSampleId: string;
  actorUserId: string;
  actorOrgId: string;
  aliquots: AliquotDefinition[];
}) {
  const parent = await prisma.sample.findFirst({
    where: sampleRefWhere(params.parentSampleId),
    include: {
      incidents: {
        // A refused split records its own LINEAGE_INCONSISTENCY incident.
        // Counting those here would block every later split forever, so only
        // other open critical incidents (seal, mismatch, ...) block a split.
        where: {
          resolutionStatus: "OPEN",
          severity: "CRITICAL",
          errorType: { not: "LINEAGE_INCONSISTENCY" },
        },
      },
      childLineageEdges: true,
    },
  });

  if (!parent) {
    return { ok: false as const, status: 404, error: "Parent sample not found" };
  }

  const ruleCheck = evaluateLineageConsistency({
    parentStage: parent.currentStage,
    parentSealIntact: parent.sealIntact,
    hasOpenCriticalIncidents: parent.incidents.length > 0,
    aliquotCount: params.aliquots.length,
  });

  if (!ruleCheck.ok) {
    const incident = await recordBlockedIncident(prisma, {
      sampleId: parent.id,
      organisationId: params.actorOrgId,
      workflowStage: parent.currentStage,
      actorUserId: params.actorUserId,
      ruleResult: ruleCheck,
    });
    return {
      ok: false as const,
      status: 422,
      error: ruleCheck.whatWentWrong,
      rule: ruleCheck,
      incident,
    };
  }

  const startIndex = parent.childLineageEdges.length;

  const createdChildren = await prisma.$transaction(async (tx) => {
    const results = [];
    for (let i = 0; i < params.aliquots.length; i++) {
      const def = params.aliquots[i];
      const suffix = String.fromCharCode(65 + startIndex + i); // A, B, C...
      const childCode = `${parent.sampleCode}-${suffix}`;
      const qrToken = generateOpaqueToken("twq", 16);

      const child = await tx.sample.create({
        data: {
          sampleCode: childCode,
          qrToken,
          sampleTypeId: parent.sampleTypeId,
          category: parent.category,
          collectionOrgId: parent.collectionOrgId,
          collectedAt: parent.collectedAt,
          collectionLocation: parent.collectionLocation,
          collectorUserId: parent.collectorUserId,
          currentCustodianId: params.actorUserId,
          currentOrgId: params.actorOrgId,
          currentStage: parent.currentStage,
          sealId: def.sealId ?? `${parent.sealId ?? "SEAL"}-${suffix}`,
          sealIntact: true,
          parentSampleId: parent.id,
          metadataJson: {
            parentSampleCode: parent.sampleCode,
            aliquotLabel: def.aliquotLabel,
            purpose: def.purpose,
          } as Prisma.InputJsonValue,
        },
      });

      const edge = await tx.sampleLineage.create({
        data: {
          parentSampleId: parent.id,
          childSampleId: child.id,
          aliquotLabel: def.aliquotLabel,
          purpose: def.purpose,
          splitVolumeOrPortion: def.splitVolumeOrPortion ?? null,
          splitByUserId: params.actorUserId,
        },
      });

      await appendSampleEvent(tx, {
        sampleId: child.id,
        eventType: "REGISTERED",
        lifecycleStage: child.currentStage,
        actorUserId: params.actorUserId,
        newCustodianId: params.actorUserId,
        fromOrgId: params.actorOrgId,
        toOrgId: params.actorOrgId,
        payloadJson: {
          derivedFromParent: parent.sampleCode,
          aliquotLabel: def.aliquotLabel,
          purpose: def.purpose,
        },
      });

      results.push({ child, edge });
    }

    await appendSampleEvent(tx, {
      sampleId: parent.id,
      eventType: "ALIQUOT_SPLIT",
      lifecycleStage: parent.currentStage,
      actorUserId: params.actorUserId,
      fromOrgId: params.actorOrgId,
      toOrgId: params.actorOrgId,
      payloadJson: {
        createdChildCodes: results.map((r) => r.child.sampleCode),
      },
    });

    return results;
  });

  return { ok: true as const, children: createdChildren };
}

export async function getSampleLineageGraph(sampleIdOrCode: string) {
  const focus = await prisma.sample.findFirst({
    where: sampleRefWhere(sampleIdOrCode),
    select: { id: true, parentSampleId: true },
  });
  if (!focus) return null;

  let rootId = focus.id;
  let currentParentId = focus.parentSampleId;
  const visited = new Set<string>([rootId]);
  while (currentParentId && !visited.has(currentParentId)) {
    visited.add(currentParentId);
    rootId = currentParentId;
    const p = await prisma.sample.findUnique({
      where: { id: currentParentId },
      select: { parentSampleId: true },
    });
    currentParentId = p?.parentSampleId ?? null;
  }

  const allNodes: Array<{
    id: string;
    sampleCode: string;
    category: string;
    currentStage: string;
    verificationStatus: string;
    sealIntact: boolean;
    orgCode: string | null;
    aliquotLabel: string | null;
    purpose: string | null;
  }> = [];
  const allEdges: Array<{
    id: string;
    source: string;
    target: string;
    label: string;
  }> = [];

  const queue = [rootId];
  const seen = new Set<string>();

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);

    const node = await prisma.sample.findUnique({
      where: { id },
      include: {
        currentOrg: { select: { code: true } },
        parentLineageEdge: true,
        childLineageEdges: true,
      },
    });
    if (!node) continue;

    allNodes.push({
      id: node.id,
      sampleCode: node.sampleCode,
      category: node.category,
      currentStage: node.currentStage,
      verificationStatus: node.verificationStatus,
      sealIntact: node.sealIntact,
      orgCode: node.currentOrg?.code ?? null,
      aliquotLabel: node.parentLineageEdge?.aliquotLabel ?? null,
      purpose: node.parentLineageEdge?.purpose ?? null,
    });

    for (const edge of node.childLineageEdges) {
      allEdges.push({
        id: edge.id,
        source: edge.parentSampleId,
        target: edge.childSampleId,
        label: edge.aliquotLabel,
      });
      queue.push(edge.childSampleId);
    }
  }

  return { rootId, nodes: allNodes, edges: allEdges };
}
