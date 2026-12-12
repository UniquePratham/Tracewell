import type { EvidenceType, LifecycleStage, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateOpaqueToken, hashCanonicalJson, sha256Hex } from "@/lib/crypto";
import { appendSampleEvent, verifyEventHashChain } from "@/lib/custody/events";
import { NEXT_STAGE } from "@/lib/custody/lifecycle";
import {
  recordBlockedIncident,
  validateSampleRegistrationRules,
  validateStageTransition,
} from "@/lib/errors/engine";
import { recordAuditLog } from "@/lib/audit";
import { buildSampleQrPayload, generateQrDataUrl } from "./qr";
import { normaliseSampleCode, sampleRefWhere } from "@/lib/sample-code";

export interface RegisterSampleInput {
  sampleCode?: string;
  sampleTypeCode: string;
  collectionOrgId: string;
  collectorUserId: string;
  collectionLocation?: string;
  sealId?: string;
  externalReference?: string;
  metadata?: Record<string, unknown>;
}

export async function registerSample(input: RegisterSampleInput) {
  const sampleType = await prisma.sampleType.findUnique({
    where: { code: input.sampleTypeCode },
  });
  if (!sampleType) {
    return {
      ok: false as const,
      status: 404,
      error: `Sample type "${input.sampleTypeCode}" not found`,
    };
  }

  // Spaces are allowed ("WBS 102"), but stored in one canonical form.
  const sampleCode = normaliseSampleCode(
    input.sampleCode?.trim() || `TW-${Date.now().toString(36).toUpperCase()}`
  );

  const externalRefHash = input.externalReference?.trim()
    ? sha256Hex(input.externalReference.trim().toLowerCase())
    : null;

  const dupCheck = await validateSampleRegistrationRules(prisma, {
    sampleCode,
    sealId: input.sealId ?? null,
    externalRefHash,
  });

  if (!dupCheck.ok) {
    const incident = await recordBlockedIncident(prisma, {
      organisationId: input.collectionOrgId,
      workflowStage: "REGISTERED",
      actorUserId: input.collectorUserId,
      ruleResult: dupCheck,
    });
    return {
      ok: false as const,
      status: 409,
      error: dupCheck.whatWentWrong,
      incident,
      rule: dupCheck,
    };
  }

  const qrToken = generateOpaqueToken("twq", 16);

  const created = await prisma.$transaction(async (tx) => {
    const sample = await tx.sample.create({
      data: {
        sampleCode,
        qrToken,
        sampleTypeId: sampleType.id,
        category: sampleType.category,
        collectionOrgId: input.collectionOrgId,
        collectionLocation: input.collectionLocation ?? null,
        collectorUserId: input.collectorUserId,
        currentCustodianId: input.collectorUserId,
        currentOrgId: input.collectionOrgId,
        currentStage: "REGISTERED",
        sealId: input.sealId ?? null,
        sealIntact: true,
        externalRefHash,
        metadataJson: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
      include: { sampleType: true, collectionOrg: true },
    });

    await appendSampleEvent(tx, {
      sampleId: sample.id,
      eventType: "REGISTERED",
      lifecycleStage: "REGISTERED",
      actorUserId: input.collectorUserId,
      newCustodianId: input.collectorUserId,
      fromOrgId: input.collectionOrgId,
      toOrgId: input.collectionOrgId,
      location: input.collectionLocation ?? null,
      payloadJson: {
        sampleCode: sample.sampleCode,
        sampleTypeCode: sampleType.code,
        category: sampleType.category,
      },
    });

    return sample;
  });

  await recordAuditLog({
    actorUserId: input.collectorUserId,
    organisationId: input.collectionOrgId,
    action: "SAMPLE_REGISTERED",
    resourceType: "Sample",
    resourceId: created.id,
    outcome: "SUCCESS",
    details: { sampleCode: created.sampleCode, category: created.category },
  });

  const qrDataUrl = await generateQrDataUrl(buildSampleQrPayload(created.qrToken));
  return { ok: true as const, sample: created, qrDataUrl };
}

export async function advanceSampleStage(params: {
  sampleId: string;
  targetStage: LifecycleStage;
  actorUserId: string;
  actorOrgId: string;
  location?: string;
  sealId?: string;
  notes?: string;
}) {
  const sample = await prisma.sample.findFirst({
    where: sampleRefWhere(params.sampleId),
  });
  if (!sample) {
    return { ok: false as const, status: 404, error: "Sample not found" };
  }

  const check = await validateStageTransition(
    prisma,
    sample.id,
    params.targetStage
  );

  if (!check.ok) {
    const incident = await prisma.$transaction(async (tx) => {
      const inc = await recordBlockedIncident(tx, {
        sampleId: sample.id,
        organisationId: params.actorOrgId,
        workflowStage: sample.currentStage,
        actorUserId: params.actorUserId,
        ruleResult: check,
      });
      await appendSampleEvent(tx, {
        sampleId: sample.id,
        eventType: "INCIDENT_BLOCKED",
        lifecycleStage: sample.currentStage,
        actorUserId: params.actorUserId,
        fromOrgId: params.actorOrgId,
        toOrgId: params.actorOrgId,
        location: params.location ?? null,
        payloadJson: {
          attemptedStage: params.targetStage,
          errorType: check.errorType,
          incidentId: inc.id,
        },
      });
      return inc;
    });

    return {
      ok: false as const,
      status: 422,
      error: check.whatWentWrong,
      rule: check,
      incident,
    };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const nextSealId =
      params.targetStage === "SEALED" && params.sealId
        ? params.sealId
        : sample.sealId;

    const s = await tx.sample.update({
      where: { id: sample.id },
      data: {
        currentStage: params.targetStage,
        collectedAt:
          params.targetStage === "COLLECTED" && !sample.collectedAt
            ? new Date()
            : sample.collectedAt,
        sealId: nextSealId,
        isArchived: params.targetStage === "ARCHIVED",
        currentCustodianId: params.actorUserId,
        // The custodian and the holding organisation move together. Updating
        // only the custodian leaves the sample attributed to the previous lab.
        currentOrgId: params.actorOrgId,
      },
    });

    const event = await appendSampleEvent(tx, {
      sampleId: sample.id,
      eventType: params.targetStage,
      lifecycleStage: params.targetStage,
      actorUserId: params.actorUserId,
      previousCustodianId: sample.currentCustodianId,
      newCustodianId: params.actorUserId,
      fromOrgId: sample.currentOrgId ?? params.actorOrgId,
      toOrgId: params.actorOrgId,
      location: params.location ?? null,
      payloadJson: {
        notes: params.notes ?? null,
        sealId: nextSealId ?? null,
      },
    });

    return { sample: s, event };
  });

  return { ok: true as const, ...updated };
}

export async function getDigitalTwin(
  idOrCodeOrToken: string,
  scope: "INTERNAL" | "PUBLIC"
) {
  const sample = await prisma.sample.findFirst({
    where: {
      OR: [
        ...sampleRefWhere(idOrCodeOrToken).OR,
        { qrToken: idOrCodeOrToken },
      ],
    },
    include: {
      sampleType: true,
      collectionOrg: {
        include: {
          dids: { where: { isActive: true }, take: 2 },
        },
      },
      currentOrg: {
        include: {
          dids: { where: { isActive: true }, take: 2 },
        },
      },
      collectorUser: { select: { id: true, name: true, role: true } },
      currentCustodian: { select: { id: true, name: true, role: true } },
      parentSample: {
        select: { id: true, sampleCode: true, category: true, currentStage: true },
      },
      childLineageEdges: {
        include: {
          childSample: {
            select: {
              id: true,
              sampleCode: true,
              currentStage: true,
              verificationStatus: true,
              currentOrg: { select: { code: true, name: true } },
            },
          },
        },
      },
      sethuAsset: true,
      events: {
        orderBy: { sequenceNumber: "asc" },
        include: {
          actorUser: { select: { id: true, name: true, role: true } },
          fromOrg: { select: { id: true, code: true, name: true } },
          toOrg: { select: { id: true, code: true, name: true } },
        },
      },
      transfers: {
        orderBy: { createdAt: "desc" },
        include: {
          fromOrg: { select: { id: true, code: true, name: true } },
          toOrg: { select: { id: true, code: true, name: true } },
          acknowledgements: {
            include: {
              actor: { select: { id: true, name: true, role: true } },
              actorOrg: { select: { id: true, code: true, name: true } },
            },
          },
        },
      },
      evidence: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          evidenceType: true,
          title: true,
          mimeType: true,
          byteSize: true,
          sha256: true,
          sethuMediaHash: true,
          storageDriver: true,
          isSimulated: true,
          lifecycleStage: true,
          createdAt: true,
          organisation: { select: { code: true, name: true } },
        },
      },
      sensorReadings: {
        orderBy: { recordedAt: "desc" },
        take: 25,
      },
      testRecords: {
        orderBy: { createdAt: "desc" },
        include: {
          organisation: { select: { code: true, name: true } },
          performedBy: { select: { name: true, role: true } },
        },
      },
      credentials: {
        orderBy: { createdAt: "desc" },
      },
      incidents: {
        orderBy: { detectedAt: "desc" },
        include: {
          organisation: { select: { code: true, name: true } },
          resolvedBy: { select: { name: true, role: true } },
        },
      },
      verificationReports: {
        orderBy: { verifiedAt: "desc" },
        take: 15,
      },
    },
  });

  if (!sample) return null;

  const chainVerification = verifyEventHashChain(sample.events);
  const qrPayload = buildSampleQrPayload(sample.qrToken);
  const qrDataUrl = await generateQrDataUrl(qrPayload);

  const pendingActions: string[] = [];
  if (sample.transfers.some((t) => t.status === "PENDING")) {
    pendingActions.push("Receiver two-party handover acknowledgement pending");
  }
  if (sample.incidents.some((i) => i.resolutionStatus === "OPEN")) {
    pendingActions.push("Open accidental error incident requires resolution");
  }
  if (!sample.sethuAsset) {
    pendingActions.push("Register sample as Sethu provenance asset");
  }

  // Surface the evidence gate for the next stage so the UI can state the
  // requirement before the operator attempts a transition that will be blocked.
  const nextStage = NEXT_STAGE[sample.currentStage] ?? null;
  const mandatoryMap = (sample.sampleType.mandatoryEvidenceByStage ??
    {}) as Record<string, EvidenceType[]>;
  const requiredForNextStage = nextStage ? mandatoryMap[nextStage] ?? [] : [];
  const presentEvidenceTypes = new Set(
    sample.evidence.map((e) => e.evidenceType)
  );
  const missingForNextStage = requiredForNextStage.filter(
    (t) => !presentEvidenceTypes.has(t)
  );

  if (scope === "PUBLIC") {
    return {
      scope: "PUBLIC" as const,
      identity: {
        sampleCode: sample.sampleCode,
        category: sample.category,
        sampleTypeName: sample.sampleType.name,
        qrToken: sample.qrToken,
        parentSampleCode: sample.parentSample?.sampleCode ?? null,
      },
      currentState: {
        currentStage: sample.currentStage,
        currentOrganisation: sample.currentOrg
          ? { code: sample.currentOrg.code, name: sample.currentOrg.name }
          : null,
        sealIntact: sample.sealIntact,
        verificationStatus: sample.verificationStatus,
        openIncidentCount: sample.incidents.filter(
          (i) => i.resolutionStatus === "OPEN"
        ).length,
      },
      chainVerification,
      custodySummary: sample.events.map((e) => ({
        sequenceNumber: e.sequenceNumber,
        eventType: e.eventType,
        lifecycleStage: e.lifecycleStage,
        fromOrg: e.fromOrg?.code ?? null,
        toOrg: e.toOrg?.code ?? null,
        timestamp: e.timestamp,
        currentEventHash: e.currentEventHash,
        sethuTxRef: e.sethuTxRef,
      })),
      evidenceHashes: sample.evidence.map((ev) => ({
        id: ev.id,
        evidenceType: ev.evidenceType,
        title: ev.title,
        sha256: ev.sha256,
        sethuMediaHash: ev.sethuMediaHash,
        isSimulated: ev.isSimulated,
        createdAt: ev.createdAt,
      })),
      trust: {
        collectionOrgDid: sample.collectionOrg.dids[0]?.did ?? null,
        currentOrgDid: sample.currentOrg?.dids[0]?.did ?? null,
        sethuAsset: sample.sethuAsset
          ? {
              sethuAssetId: sample.sethuAsset.sethuAssetId,
              creatorDid: sample.sethuAsset.creatorDid,
              currentOwnerDid: sample.sethuAsset.currentOwnerDid,
              metadataHash: sample.sethuAsset.metadataHash,
              mediaHash: sample.sethuAsset.mediaHash,
              syncStatus: sample.sethuAsset.syncStatus,
            }
          : null,
        credentials: sample.credentials.map((c) => ({
          id: c.id,
          sethuCredentialId: c.sethuCredentialId,
          milestoneType: c.milestoneType,
          schemaId: c.schemaId,
          issuerDid: c.issuerDid,
          status: c.status,
          issuedAt: c.issuedAt,
          revokedAt: c.revokedAt,
          suspendedAt: c.suspendedAt,
        })),
        verificationReports: sample.verificationReports,
      },
      lineage: {
        parentSampleCode: sample.parentSample?.sampleCode ?? null,
        children: sample.childLineageEdges.map((edge) => ({
          aliquotLabel: edge.aliquotLabel,
          purpose: edge.purpose,
          sampleCode: edge.childSample.sampleCode,
          currentStage: edge.childSample.currentStage,
          verificationStatus: edge.childSample.verificationStatus,
        })),
      },
    };
  }

  return {
    scope: "INTERNAL" as const,
    sample,
    qrPayload,
    qrDataUrl,
    chainVerification,
    pendingActions,
    nextStage,
    evidenceGate: {
      nextStage,
      requiredEvidenceTypes: requiredForNextStage,
      presentEvidenceTypes: [...presentEvidenceTypes],
      missingEvidenceTypes: missingForNextStage,
      satisfied: missingForNextStage.length === 0,
    },
    metadataHashPreview: `0x${hashCanonicalJson({
      sampleCode: sample.sampleCode,
      category: sample.category,
      sampleTypeCode: sample.sampleType.code,
      collectionOrgCode: sample.collectionOrg.code,
    })}`,
  };
}
