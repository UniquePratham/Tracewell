import type {
  EvidenceType,
  LifecycleStage,
  Prisma,
  PrismaClient,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashCanonicalJson } from "@/lib/crypto";
import { recordAuditLog } from "@/lib/audit";
import {
  evaluateBrokenSeal,
  evaluateDuplicateRegistration,
  evaluateInvalidLifecycleTransition,
  evaluateMissingAcknowledgement,
  evaluateMissingEvidence,
  evaluateStorageConditions,
  type RuleCheckResult,
} from "./rules";

type DbClient = Prisma.TransactionClient | PrismaClient;

export async function recordBlockedIncident(
  db: DbClient,
  params: {
    sampleId?: string | null;
    transferId?: string | null;
    organisationId?: string | null;
    workflowStage?: LifecycleStage | null;
    actorUserId?: string | null;
    ruleResult: Extract<RuleCheckResult, { ok: false }>;
  }
) {
  const incident = await db.errorIncident.create({
    data: {
      sampleId: params.sampleId ?? null,
      transferId: params.transferId ?? null,
      organisationId: params.organisationId ?? null,
      workflowStage: params.workflowStage ?? null,
      errorType: params.ruleResult.errorType,
      severity: params.ruleResult.severity,
      whatWentWrong: params.ruleResult.whatWentWrong,
      whyBlocked: params.ruleResult.whyBlocked,
      howToResolve: params.ruleResult.howToResolve,
      contextJson: (params.ruleResult.context ?? {}) as Prisma.InputJsonValue,
    },
  });

  await recordAuditLog({
    actorUserId: params.actorUserId ?? null,
    organisationId: params.organisationId ?? null,
    action: `RULE_BLOCKED_${params.ruleResult.errorType}`,
    resourceType: params.sampleId ? "Sample" : "CustodyTransfer",
    resourceId: params.sampleId ?? params.transferId ?? incident.id,
    outcome: "BLOCKED",
    details: {
      incidentId: incident.id,
      errorType: params.ruleResult.errorType,
      whatWentWrong: params.ruleResult.whatWentWrong,
    },
  });

  return incident;
}

export async function checkIdempotency(params: {
  key: string | null | undefined;
  scope: string;
  requestPayload: unknown;
}) {
  if (!params.key) return { hit: false as const };
  const requestHash = hashCanonicalJson(params.requestPayload);
  const existing = await prisma.idempotencyRecord.findUnique({
    where: { idempotencyKey: params.key },
  });
  if (!existing || existing.expiresAt < new Date()) {
    return { hit: false as const, requestHash };
  }
  if (existing.requestHash !== requestHash || existing.scope !== params.scope) {
    return {
      hit: true as const,
      conflict: true as const,
      requestHash,
    };
  }
  return {
    hit: true as const,
    conflict: false as const,
    status: existing.responseStatus,
    body: existing.responseBody,
    requestHash,
  };
}

export async function saveIdempotency(params: {
  key: string | null | undefined;
  scope: string;
  requestPayload: unknown;
  responseStatus: number;
  responseBody: unknown;
}) {
  if (!params.key) return;
  const requestHash = hashCanonicalJson(params.requestPayload);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.idempotencyRecord.upsert({
    where: { idempotencyKey: params.key },
    create: {
      idempotencyKey: params.key,
      scope: params.scope,
      requestHash,
      responseStatus: params.responseStatus,
      responseBody: params.responseBody as Prisma.InputJsonValue,
      expiresAt,
    },
    update: {
      responseStatus: params.responseStatus,
      responseBody: params.responseBody as Prisma.InputJsonValue,
      expiresAt,
    },
  });
}

export async function validateSampleRegistrationRules(
  db: DbClient,
  params: {
    sampleCode: string;
    sealId?: string | null;
    externalRefHash?: string | null;
  }
): Promise<RuleCheckResult> {
  const matches: Array<{ sampleCode: string; matchedOn: string }> = [];

  const byCode = await db.sample.findUnique({
    where: { sampleCode: params.sampleCode },
    select: { sampleCode: true },
  });
  if (byCode) {
    matches.push({ sampleCode: byCode.sampleCode, matchedOn: "sampleCode" });
  }

  if (params.sealId) {
    const bySeal = await db.sample.findFirst({
      where: { sealId: params.sealId },
      select: { sampleCode: true },
    });
    if (bySeal) {
      matches.push({ sampleCode: bySeal.sampleCode, matchedOn: "sealId" });
    }
  }

  if (params.externalRefHash) {
    const byExt = await db.sample.findFirst({
      where: { externalRefHash: params.externalRefHash },
      select: { sampleCode: true },
    });
    if (byExt) {
      matches.push({
        sampleCode: byExt.sampleCode,
        matchedOn: "externalRefHash",
      });
    }
  }

  return evaluateDuplicateRegistration(matches);
}

export async function validateStageTransition(
  db: DbClient,
  sampleId: string,
  targetStage: LifecycleStage
): Promise<RuleCheckResult> {
  const sample = await db.sample.findUnique({
    where: { id: sampleId },
    include: {
      sampleType: true,
      evidence: { select: { evidenceType: true } },
      transfers: {
        where: { status: "PENDING" },
        select: { transferRef: true, status: true },
      },
    },
  });
  if (!sample) {
    return {
      ok: false,
      errorType: "INVALID_LIFECYCLE_TRANSITION",
      severity: "HIGH",
      whatWentWrong: `Sample ${sampleId} not found.`,
      whyBlocked: "Target sample does not exist.",
      howToResolve: "Verify the sample ID and try again.",
    };
  }

  const sealCheck = evaluateBrokenSeal({
    expectedSealId: sample.sealId,
    observedSealId: sample.sealId,
    sealIntact: sample.sealIntact,
  });
  // A broken seal blocks every forward transition. Comparing the stored seal id
  // with itself can never fail, so only the sealIntact flag is meaningful here.
  if (!sealCheck.ok && targetStage !== "ARCHIVED") {
    return sealCheck;
  }

  const transitionCheck = evaluateInvalidLifecycleTransition(
    sample.currentStage,
    targetStage
  );
  if (!transitionCheck.ok) {
    return transitionCheck;
  }

  if (
    ["VERIFIED", "PROCESSING", "TESTED", "RESULT_PUBLISHED"].includes(
      targetStage
    )
  ) {
    const ackCheck = evaluateMissingAcknowledgement(sample.transfers);
    if (!ackCheck.ok) return ackCheck;
  }

  const mandatoryMap = (sample.sampleType.mandatoryEvidenceByStage ??
    {}) as Record<string, EvidenceType[]>;
  const required = mandatoryMap[targetStage] ?? [];
  if (required.length > 0) {
    const evCheck = evaluateMissingEvidence({
      targetStage,
      requiredEvidenceTypes: required,
      presentEvidenceTypes: sample.evidence.map((e) => e.evidenceType),
    });
    if (!evCheck.ok) return evCheck;
  }

  return { ok: true };
}

export function checkTelemetryThreshold(params: {
  temperatureC: number;
  minTempC: number | null;
  maxTempC: number | null;
  isSimulated: boolean;
}): RuleCheckResult {
  return evaluateStorageConditions(params);
}
