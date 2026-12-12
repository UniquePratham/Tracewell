import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateOpaqueToken, hashCanonicalJsonSethu } from "@/lib/crypto";
import { getSethuClient, SethuApiError } from "./client";
import { ensureHumanDidForUser } from "./identity";
import { dispatchOutboxBatch, enqueueOutboxJob } from "./outbox";
import { TRACEWELL_LIFECYCLE_SCHEMA_ID } from "./schemas";
import { appendSampleEvent } from "@/lib/custody/events";
import { sampleRefWhere } from "@/lib/sample-code";

export async function issueMilestoneCredential(params: {
  sampleId: string;
  milestoneType: string;
  actorUserId: string;
  issuerOrgId: string;
  schemaId?: string;
  validDays?: number;
  syncNow?: boolean;
}) {
  const sample = await prisma.sample.findFirst({
    where: sampleRefWhere(params.sampleId),
    include: {
      sampleType: true,
      currentOrg: true,
      evidence: { orderBy: { createdAt: "desc" }, take: 1 },
      sensorReadings: { orderBy: { recordedAt: "desc" }, take: 1 },
    },
  });
  if (!sample) {
    return { ok: false as const, status: 404, error: "Sample not found" };
  }

  const issuerOrgDid = await prisma.organisationDID.findFirst({
    where: {
      organisationId: params.issuerOrgId,
      subjectType: "Organization",
      isActive: true,
    },
  });
  if (!issuerOrgDid) {
    return {
      ok: false as const,
      status: 422,
      error:
        "Issuing organisation does not have an active Sethu DID. Run Sethu Bootstrap first.",
    };
  }

  // The holder must be the person the credential is about. Picking any active
  // Human DID hands the credential to an unrelated user's identity.
  let holderDidRecord = await prisma.organisationDID.findFirst({
    where: {
      userId: params.actorUserId,
      subjectType: "Human",
      isActive: true,
    },
  });
  if (!holderDidRecord) {
    try {
      holderDidRecord = await ensureHumanDidForUser(params.actorUserId);
    } catch (err) {
      return {
        ok: false as const,
        status: 503,
        error:
          err instanceof Error
            ? err.message
            : "Could not resolve or create Sethu Holder DID",
      };
    }
  }

  const schemaId = params.schemaId ?? TRACEWELL_LIFECYCLE_SCHEMA_ID;
  const schemaRow = await prisma.credentialSchema.findUnique({
    where: { schemaId },
  });
  const issuerPerm = await prisma.issuerPermission.findUnique({
    where: {
      issuerDid_schemaId: { issuerDid: issuerOrgDid.did, schemaId },
    },
  });

  if (schemaRow && schemaRow.sethuStatus !== "ACTIVE") {
    return {
      ok: false as const,
      status: 409,
      error: `Schema ${schemaId} is currently ${schemaRow.sethuStatus} on Sethu (requires organiser approval before issuing).`,
    };
  }
  if (issuerPerm && issuerPerm.status !== "APPROVED") {
    return {
      ok: false as const,
      status: 403,
      error: `Issuer DID ${issuerOrgDid.did} is currently ${issuerPerm.status} for schema ${schemaId} (requires organiser approval).`,
    };
  }

  const evidenceHash =
    sample.evidence[0]?.sethuMediaHash ??
    hashCanonicalJsonSethu({
      sampleCode: sample.sampleCode,
      stage: sample.currentStage,
      milestone: params.milestoneType,
    });

  const claims: Record<string, unknown> = {
    sample_code: sample.sampleCode,
    sample_category: sample.category,
    milestone_type: params.milestoneType,
    lifecycle_stage: sample.currentStage,
    organisation_code: sample.currentOrg?.code ?? "TRACEWELL",
    evidence_hash: evidenceHash,
    recorded_at: new Date().toISOString(),
    is_simulated_telemetry: sample.sensorReadings[0]?.isSimulated ?? false,
  };

  const validUntil = new Date(
    Date.now() + (params.validDays ?? 180) * 24 * 3600 * 1000
  );

  const localCred = await prisma.$transaction(async (tx) => {
    const cred = await tx.credential.create({
      data: {
        sampleId: sample.id,
        milestoneType: params.milestoneType,
        schemaId,
        issuerDid: issuerOrgDid.did,
        holderDid: holderDidRecord.did,
        claimsJson: claims as Prisma.InputJsonValue,
        status: "QUEUED",
        validUntil,
      },
    });

    await enqueueOutboxJob(tx, {
      jobType: "ISSUE_CREDENTIAL",
      dedupeKey: `issue-cred:${cred.id}`,
      sampleId: sample.id,
      payload: {
        localCredentialId: cred.id,
        issuer_did: issuerOrgDid.did,
        schema_id: schemaId,
        holder_did: holderDidRecord.did,
        claims,
        valid_until: validUntil.toISOString(),
      },
    });

    await appendSampleEvent(tx, {
      sampleId: sample.id,
      eventType: "CREDENTIAL_QUEUED",
      lifecycleStage: sample.currentStage,
      actorUserId: params.actorUserId,
      fromOrgId: params.issuerOrgId,
      toOrgId: params.issuerOrgId,
      credentialId: cred.id,
      eventStatus: "PENDING_SETHU",
      payloadJson: {
        localCredentialId: cred.id,
        milestoneType: params.milestoneType,
        schemaId,
      },
    });

    return cred;
  });

  if (params.syncNow !== false) {
    await dispatchOutboxBatch({ limit: 5 }).catch(() => null);
  }

  const refreshed = await prisma.credential.findUnique({
    where: { id: localCred.id },
  });

  return { ok: true as const, credential: refreshed ?? localCred };
}

export async function verifyCredentialWithFreshNonce(params: {
  credentialId?: string;
  rawPresentationOrJwt?: string;
  disclose?: string[];
  audience: string;
  verifierUserId?: string | null;
}) {
  const client = getSethuClient();
  const nonce = generateOpaqueToken("n", 12);

  let localCred = null;
  if (params.credentialId) {
    localCred = await prisma.credential.findFirst({
      where: {
        OR: [
          { id: params.credentialId },
          { sethuCredentialId: params.credentialId },
        ],
      },
    });
    if (!localCred) {
      return { ok: false as const, status: 404, error: "Credential not found" };
    }
  }

  let presentationString = params.rawPresentationOrJwt ?? "";

  if (!presentationString && localCred?.sethuCredentialId) {
    if (params.disclose && params.disclose.length > 0) {
      // Sethu rejects claims the schema does not mark disclosable (for example
      // sample_code). Report that as a client error instead of a 500.
      try {
        const pres = await client.createPresentation({
          credential_id: localCred.sethuCredentialId,
          holder_did: localCred.holderDid,
          disclose: params.disclose,
          nonce,
          audience: params.audience,
        });
        presentationString = pres.presentation;
      } catch (err) {
        if (err instanceof SethuApiError) {
          return { ok: false as const, status: err.status, error: err.message };
        }
        throw err;
      }
    } else if (localCred.signedJwt) {
      presentationString = localCred.signedJwt;
    }
  }

  if (!presentationString) {
    return {
      ok: false as const,
      status: 422,
      error:
        "No signed Sethu credential or presentation string is available yet for verification.",
    };
  }

  let verifyRes;
  try {
    verifyRes = await client.verifyCredential({
      credential: presentationString,
      nonce: params.disclose && params.disclose.length > 0 ? nonce : undefined,
      audience:
        params.disclose && params.disclose.length > 0
          ? params.audience
          : undefined,
    });
  } catch (err) {
    if (err instanceof SethuApiError) {
      return { ok: false as const, status: err.status, error: err.message };
    }
    throw err;
  }

  const report = await prisma.verificationReport.create({
    data: {
      sampleId: localCred?.sampleId ?? null,
      credentialId: localCred?.id ?? null,
      sethuCredentialId: localCred?.sethuCredentialId ?? null,
      verifierUserId: params.verifierUserId ?? null,
      nonce,
      audience: params.audience,
      valid: Boolean(verifyRes.valid),
      checksJson: (verifyRes.checks ?? {}) as Prisma.InputJsonValue,
      revealedClaimsJson: (verifyRes.revealed_claims ??
        null) as Prisma.InputJsonValue,
      verificationSource: "SETHU_LIVE",
    },
  });

  return {
    ok: true as const,
    report,
    sethuResponse: verifyRes,
  };
}

export async function updateCredentialLifecycleStatus(params: {
  credentialId: string;
  action: "REVOKE" | "SUSPEND" | "REINSTATE";
  actorUserId: string;
}) {
  const cred = await prisma.credential.findFirst({
    where: {
      OR: [
        { id: params.credentialId },
        { sethuCredentialId: params.credentialId },
      ],
    },
  });
  if (!cred) {
    return { ok: false as const, status: 404, error: "Credential not found" };
  }
  if (!cred.sethuCredentialId) {
    return {
      ok: false as const,
      status: 409,
      error: "Credential has not been issued to Sethu yet",
    };
  }

  const jobTypeMap = {
    REVOKE: "REVOKE_CREDENTIAL",
    SUSPEND: "SUSPEND_CREDENTIAL",
    REINSTATE: "REINSTATE_CREDENTIAL",
  } as const;

  await enqueueOutboxJob(prisma, {
    jobType: jobTypeMap[params.action],
    dedupeKey: `${params.action.toLowerCase()}:${cred.sethuCredentialId}:${Date.now()}`,
    sampleId: cred.sampleId,
    payload: {
      sethuCredentialId: cred.sethuCredentialId,
      localCredentialId: cred.id,
    },
  });

  const summary = await dispatchOutboxBatch({ limit: 5 });
  const updated = await prisma.credential.findUnique({
    where: { id: cred.id },
  });

  return { ok: true as const, credential: updated, outboxSummary: summary };
}
