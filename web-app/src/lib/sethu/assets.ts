import { prisma } from "@/lib/db";
import { hashCanonicalJsonSethu } from "@/lib/crypto";
import { getSethuClient } from "./client";
import { dispatchOutboxBatch, enqueueOutboxJob } from "./outbox";
import { appendSampleEvent } from "@/lib/custody/events";
import { sampleRefWhere } from "@/lib/sample-code";

export async function registerSampleAsSethuAsset(params: {
  sampleId: string;
  actorUserId: string;
  actorOrgId: string;
  syncNow?: boolean;
}) {
  const sample = await prisma.sample.findFirst({
    where: sampleRefWhere(params.sampleId),
    include: {
      sampleType: true,
      collectionOrg: {
        include: { dids: { where: { isActive: true, subjectType: "Organization" }, take: 1 } },
      },
      currentOrg: {
        include: { dids: { where: { isActive: true, subjectType: "Organization" }, take: 1 } },
      },
      evidence: { orderBy: { createdAt: "desc" }, take: 1 },
      sethuAsset: true,
    },
  });

  if (!sample) {
    return { ok: false as const, status: 404, error: "Sample not found" };
  }
  if (sample.sethuAsset) {
    return { ok: true as const, asset: sample.sethuAsset, alreadyRegistered: true };
  }

  const creatorDid = sample.collectionOrg.dids[0]?.did;
  if (!creatorDid) {
    return {
      ok: false as const,
      status: 422,
      error: `Collection organisation ${sample.collectionOrg.code} does not have an active Sethu DID yet. Run Sethu Bootstrap in Credentials/Admin first.`,
    };
  }
  const ownerDid = sample.currentOrg?.dids[0]?.did ?? creatorDid;

  // Strictly non-PII public provenance hashes
  const metadataHash = hashCanonicalJsonSethu({
    sampleCode: sample.sampleCode,
    category: sample.category,
    sampleTypeCode: sample.sampleType.code,
    collectionOrgCode: sample.collectionOrg.code,
    sealIntact: sample.sealIntact,
  });
  const mediaHash = sample.evidence[0]?.sethuMediaHash ?? metadataHash;
  const sethuAssetId = `tracewell-${sample.sampleCode.toLowerCase()}-${sample.id.slice(-6)}`;

  const asset = await prisma.$transaction(async (tx) => {
    const created = await tx.sampleAsset.create({
      data: {
        sampleId: sample.id,
        sethuAssetId,
        creatorDid,
        currentOwnerDid: ownerDid,
        metadataHash,
        mediaHash,
        syncStatus: "QUEUED",
      },
    });

    await enqueueOutboxJob(tx, {
      jobType: "REGISTER_ASSET",
      dedupeKey: `register-asset:${sample.id}`,
      sampleId: sample.id,
      payload: {
        asset_id: sethuAssetId,
        creator_did: creatorDid,
        owner_did: ownerDid,
        metadata_hash: metadataHash,
        media_hash: mediaHash,
      },
    });

    await appendSampleEvent(tx, {
      sampleId: sample.id,
      eventType: "SETHU_ASSET_QUEUED",
      lifecycleStage: sample.currentStage,
      actorUserId: params.actorUserId,
      fromOrgId: params.actorOrgId,
      toOrgId: params.actorOrgId,
      sethuTxRef: sethuAssetId,
      eventStatus: "PENDING_SETHU",
      payloadJson: {
        sethuAssetId,
        creatorDid,
        metadataHash,
        mediaHash,
      },
    });

    return created;
  });

  if (params.syncNow !== false) {
    await dispatchOutboxBatch({ limit: 5 }).catch(() => null);
  }

  const refreshed = await prisma.sampleAsset.findUnique({
    where: { id: asset.id },
  });

  return { ok: true as const, asset: refreshed ?? asset, alreadyRegistered: false };
}

export async function fetchSethuAssetLive(sethuAssetId: string) {
  const client = getSethuClient();
  try {
    const [asset, history, proofBundle] = await Promise.all([
      client.getAsset(sethuAssetId),
      client.getAssetHistory(sethuAssetId),
      client.getAssetProofBundle(sethuAssetId),
    ]);
    return {
      available: true as const,
      asset,
      history,
      proofBundle,
    };
  } catch (err) {
    return {
      available: false as const,
      error: err instanceof Error ? err.message : "Failed to fetch Sethu asset",
    };
  }
}
