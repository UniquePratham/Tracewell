import type { OutboxJob, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSethuClient, SethuApiError, type SethuClient } from "./client";

export type OutboxDb = Prisma.TransactionClient | PrismaClient;

/** A job stuck in PROCESSING longer than this is assumed abandoned. */
const STALE_PROCESSING_MS = 5 * 60 * 1000;

export type OutboxJobType =
  | "REGISTER_ASSET"
  | "TRANSFER_ASSET"
  | "ISSUE_CREDENTIAL"
  | "REVOKE_CREDENTIAL"
  | "SUSPEND_CREDENTIAL"
  | "REINSTATE_CREDENTIAL";

export async function enqueueOutboxJob(
  db: OutboxDb,
  input: {
    jobType: OutboxJobType;
    dedupeKey: string;
    sampleId?: string | null;
    payload: Record<string, unknown>;
  }
): Promise<OutboxJob> {
  return db.outboxJob.upsert({
    where: { dedupeKey: input.dedupeKey },
    create: {
      jobType: input.jobType,
      dedupeKey: input.dedupeKey,
      sampleId: input.sampleId ?? null,
      payloadJson: input.payload as Prisma.InputJsonValue,
      status: "PENDING",
      nextRunAt: new Date(),
    },
    update: {},
  });
}

export function computeBackoffSeconds(attempts: number, retryAfterSec?: number): number {
  if (retryAfterSec && retryAfterSec > 0) {
    return retryAfterSec;
  }
  const base = Math.min(300, Math.pow(2, Math.max(1, attempts)) * 2);
  const jitter = Math.floor(Math.random() * 3);
  return base + jitter;
}

async function executeSingleJob(job: OutboxJob, client: SethuClient): Promise<void> {
  const payload = job.payloadJson as Record<string, unknown>;

  switch (job.jobType as OutboxJobType) {
    case "REGISTER_ASSET": {
      const assetId = String(payload.asset_id);
      const res = await client.registerAsset({
        asset_id: assetId,
        creator_did: String(payload.creator_did),
        owner_did: String(payload.owner_did ?? payload.creator_did),
        metadata_hash: String(payload.metadata_hash),
        media_hash: String(payload.media_hash),
        metadata_uri: payload.metadata_uri
          ? String(payload.metadata_uri)
          : undefined,
        media_uri: payload.media_uri ? String(payload.media_uri) : undefined,
      });

      await prisma.sampleAsset.updateMany({
        where: { sethuAssetId: assetId },
        data: {
          syncStatus: "REGISTERED",
          currentOwnerDid: res.current_owner_id ?? res.owner_did ?? String(payload.owner_did ?? payload.creator_did),
          lastSyncedAt: new Date(),
          rawResponseJson: res as unknown as Prisma.InputJsonValue,
        },
      });
      return;
    }

    case "TRANSFER_ASSET": {
      const assetId = String(payload.asset_id);
      const transferId = payload.transferId ? String(payload.transferId) : null;
      const res = await client.transferAsset(assetId, {
        new_owner_did: String(payload.new_owner_did),
        expected_owner_did: payload.expected_owner_did
          ? String(payload.expected_owner_did)
          : undefined,
      });

      await prisma.sampleAsset.updateMany({
        where: { sethuAssetId: assetId },
        data: {
          syncStatus: "TRANSFERRED",
          currentOwnerDid: res.current_owner_id ?? res.owner_did ?? String(payload.new_owner_did),
          lastSyncedAt: new Date(),
          rawResponseJson: res as unknown as Prisma.InputJsonValue,
        },
      });

      if (transferId) {
        await prisma.custodyTransfer.update({
          where: { id: transferId },
          data: {
            sethuTransferStatus: "COMMITTED",
            // Only a hash Sethu actually returned; never a locally made stand-in.
            sethuTxRef: res.tx_hash ?? null,
          },
        });
      }
      return;
    }

    case "ISSUE_CREDENTIAL": {
      const localCredId = String(payload.localCredentialId);
      const res = await client.issueCredential({
        issuer_did: String(payload.issuer_did),
        schema_id: String(payload.schema_id),
        holder_did: String(payload.holder_did),
        claims: (payload.claims ?? {}) as Record<string, unknown>,
        valid_until: payload.valid_until
          ? String(payload.valid_until)
          : undefined,
      });

      await prisma.credential.update({
        where: { id: localCredId },
        data: {
          sethuCredentialId: res.credential_id,
          signedJwt: res.credential ?? null,
          status: "ACTIVE",
          issuedAt: new Date(),
        },
      });

      if (job.sampleId) {
        await prisma.sample.update({
          where: { id: job.sampleId },
          data: { verificationStatus: "VERIFIED" },
        });
      }
      return;
    }

    case "REVOKE_CREDENTIAL": {
      const sethuCredId = String(payload.sethuCredentialId);
      await client.revokeCredential(sethuCredId);
      await prisma.credential.updateMany({
        where: { sethuCredentialId: sethuCredId },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
      if (job.sampleId) {
        await prisma.sample.update({
          where: { id: job.sampleId },
          data: { verificationStatus: "REVOKED" },
        });
      }
      return;
    }

    case "SUSPEND_CREDENTIAL": {
      const sethuCredId = String(payload.sethuCredentialId);
      await client.suspendCredential(sethuCredId);
      await prisma.credential.updateMany({
        where: { sethuCredentialId: sethuCredId },
        data: { status: "SUSPENDED", suspendedAt: new Date() },
      });
      if (job.sampleId) {
        await prisma.sample.update({
          where: { id: job.sampleId },
          data: { verificationStatus: "SUSPENDED" },
        });
      }
      return;
    }

    case "REINSTATE_CREDENTIAL": {
      const sethuCredId = String(payload.sethuCredentialId);
      await client.reinstateCredential(sethuCredId);
      await prisma.credential.updateMany({
        where: { sethuCredentialId: sethuCredId },
        data: { status: "ACTIVE", suspendedAt: null },
      });
      if (job.sampleId) {
        await prisma.sample.update({
          where: { id: job.sampleId },
          data: { verificationStatus: "VERIFIED" },
        });
      }
      return;
    }
  }
}

export async function dispatchOutboxBatch(opts: {
  limit?: number;
  client?: SethuClient;
} = {}) {
  const limit = opts.limit ?? 5;
  const client = opts.client ?? getSethuClient();

  const claimed = await prisma.$transaction(async (tx) => {
    // Reclaim jobs whose worker died mid-flight. Without this a crash between
    // the claim and the completion leaves the row PROCESSING forever.
    await tx.outboxJob.updateMany({
      where: {
        status: "PROCESSING",
        updatedAt: { lt: new Date(Date.now() - STALE_PROCESSING_MS) },
      },
      data: { status: "FAILED", nextRunAt: new Date() },
    });

    const jobs = await tx.$queryRaw<OutboxJob[]>`
      SELECT * FROM "OutboxJob"
      WHERE "status" IN ('PENDING', 'FAILED')
        AND "nextRunAt" <= NOW()
      ORDER BY "createdAt" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    `;
    if (jobs.length === 0) return [];
    await tx.outboxJob.updateMany({
      where: { id: { in: jobs.map((j) => j.id) } },
      data: { status: "PROCESSING" },
    });
    return jobs;
  });

  const summary = {
    claimed: claimed.length,
    completed: 0,
    retried: 0,
    deadLettered: 0,
  };

  for (const job of claimed) {
    try {
      await executeSingleJob(job, client);
      await prisma.outboxJob.update({
        where: { id: job.id },
        data: {
          status: "COMPLETED",
          attempts: job.attempts + 1,
          lastError: null,
        },
      });
      summary.completed += 1;
    } catch (err) {
      const nextAttempts = job.attempts + 1;
      const isSethu = err instanceof SethuApiError;
      const shouldDeadLetter =
        (isSethu && err.isPermanentClientError) ||
        nextAttempts >= job.maxAttempts;

      if (shouldDeadLetter) {
        await prisma.outboxJob.update({
          where: { id: job.id },
          data: {
            status: "DEAD_LETTER",
            attempts: nextAttempts,
            lastHttpStatus: isSethu ? err.status : null,
            lastError: err instanceof Error ? err.message : "Outbox job failed",
          },
        });
        summary.deadLettered += 1;
      } else {
        const delaySec = computeBackoffSeconds(
          nextAttempts,
          isSethu ? err.retryAfterSeconds : undefined
        );
        await prisma.outboxJob.update({
          where: { id: job.id },
          data: {
            status: "FAILED",
            attempts: nextAttempts,
            lastHttpStatus: isSethu ? err.status : null,
            lastError: err instanceof Error ? err.message : "Transient error",
            nextRunAt: new Date(Date.now() + delaySec * 1000),
          },
        });
        summary.retried += 1;
      }
    }
  }

  return summary;
}

let kickTimer: ReturnType<typeof setTimeout> | null = null;

export function kickOutboxWorker(delayMs = 250): void {
  if (kickTimer) return;
  kickTimer = setTimeout(() => {
    kickTimer = null;
    void dispatchOutboxBatch({ limit: 5 }).catch(() => {
      // Errors are tracked per OutboxJob row and SethuHealthState
    });
  }, delayMs);
}
