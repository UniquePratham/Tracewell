import type { LifecycleStage, Prisma, PrismaClient } from "@prisma/client";
import { hashCanonicalJson } from "@/lib/crypto";

export const GENESIS_EVENT_HASH = "0".repeat(64);

export type DbExecutor = Prisma.TransactionClient | PrismaClient;

export interface EventHashInput {
  sampleId: string;
  sequenceNumber: number;
  eventType: string;
  lifecycleStage: LifecycleStage | null;
  actorUserId: string | null;
  previousCustodianId: string | null;
  newCustodianId: string | null;
  fromOrgId: string | null;
  toOrgId: string | null;
  timestamp: string;
  location: string | null;
  evidenceIds: string[];
  previousEventHash: string;
  correctsEventId: string | null;
  payloadJson: unknown;
}

export function computeEventHash(input: EventHashInput): string {
  return hashCanonicalJson({
    sampleId: input.sampleId,
    sequenceNumber: input.sequenceNumber,
    eventType: input.eventType,
    lifecycleStage: input.lifecycleStage,
    actorUserId: input.actorUserId,
    previousCustodianId: input.previousCustodianId,
    newCustodianId: input.newCustodianId,
    fromOrgId: input.fromOrgId,
    toOrgId: input.toOrgId,
    timestamp: input.timestamp,
    location: input.location,
    evidenceIds: [...input.evidenceIds].sort(),
    previousEventHash: input.previousEventHash,
    correctsEventId: input.correctsEventId,
    payloadJson: input.payloadJson ?? {},
  });
}

export interface AppendSampleEventInput {
  sampleId: string;
  eventType: string;
  lifecycleStage?: LifecycleStage | null;
  actorUserId?: string | null;
  previousCustodianId?: string | null;
  newCustodianId?: string | null;
  fromOrgId?: string | null;
  toOrgId?: string | null;
  timestamp?: Date;
  location?: string | null;
  evidenceIds?: string[];
  sethuTxRef?: string | null;
  credentialId?: string | null;
  eventStatus?: string;
  correctsEventId?: string | null;
  payloadJson?: Record<string, unknown>;
}

export async function appendSampleEvent(
  db: DbExecutor,
  input: AppendSampleEventInput
) {
  // Two concurrent appends can read the same tail and compute the same
  // sequence number. Inside a transaction, a unique-constraint error aborts
  // the whole Postgres transaction, so retrying there cannot succeed. Instead
  // take a row lock on the sample first: the second writer waits until the
  // first commits and then reads the new tail. The lock is held until the
  // caller's transaction ends.
  await db.$queryRaw`SELECT "id" FROM "Sample" WHERE "id" = ${input.sampleId} FOR UPDATE`;

  // Outside a transaction (autocommit) the lock above is released at once, so
  // keep the retry for that case: each statement stands alone and a fresh read
  // after a P2002 is valid.
  const MAX_ATTEMPTS = 5;
  for (let attempt = 1; ; attempt++) {
    const prev = await db.sampleEvent.findFirst({
      where: { sampleId: input.sampleId },
      orderBy: { sequenceNumber: "desc" },
      select: { sequenceNumber: true, currentEventHash: true },
    });

    const sequenceNumber = prev ? prev.sequenceNumber + 1 : 1;
    const previousEventHash = prev ? prev.currentEventHash : GENESIS_EVENT_HASH;
    const timestamp = input.timestamp ?? new Date();
    const evidenceIds = input.evidenceIds ?? [];
    const payloadJson = input.payloadJson ?? {};

    const currentEventHash = computeEventHash({
      sampleId: input.sampleId,
      sequenceNumber,
      eventType: input.eventType,
      lifecycleStage: input.lifecycleStage ?? null,
      actorUserId: input.actorUserId ?? null,
      previousCustodianId: input.previousCustodianId ?? null,
      newCustodianId: input.newCustodianId ?? null,
      fromOrgId: input.fromOrgId ?? null,
      toOrgId: input.toOrgId ?? null,
      timestamp: timestamp.toISOString(),
      location: input.location ?? null,
      evidenceIds,
      previousEventHash,
      correctsEventId: input.correctsEventId ?? null,
      payloadJson,
    });

    try {
      return await db.sampleEvent.create({
        data: {
          sampleId: input.sampleId,
          sequenceNumber,
          eventType: input.eventType,
          lifecycleStage: input.lifecycleStage ?? null,
          actorUserId: input.actorUserId ?? null,
          previousCustodianId: input.previousCustodianId ?? null,
          newCustodianId: input.newCustodianId ?? null,
          fromOrgId: input.fromOrgId ?? null,
          toOrgId: input.toOrgId ?? null,
          timestamp,
          location: input.location ?? null,
          evidenceIds,
          previousEventHash,
          currentEventHash,
          sethuTxRef: input.sethuTxRef ?? null,
          credentialId: input.credentialId ?? null,
          eventStatus: input.eventStatus ?? "RECORDED",
          correctsEventId: input.correctsEventId ?? null,
          payloadJson: payloadJson as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS || !isUniqueConstraintError(err)) {
        throw err;
      }
    }
  }
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

export interface VerifiableEventRecord {
  sequenceNumber: number;
  sampleId: string;
  eventType: string;
  lifecycleStage: LifecycleStage | null;
  actorUserId: string | null;
  previousCustodianId: string | null;
  newCustodianId: string | null;
  fromOrgId: string | null;
  toOrgId: string | null;
  timestamp: Date | string;
  location: string | null;
  evidenceIds: string[];
  previousEventHash: string;
  currentEventHash: string;
  correctsEventId: string | null;
  payloadJson: unknown;
}

export interface ChainVerificationResult {
  valid: boolean;
  checkedCount: number;
  brokenAtSequence?: number;
  reason?: string;
}

export function verifyEventHashChain(
  events: VerifiableEventRecord[]
): ChainVerificationResult {
  const sorted = [...events].sort((a, b) => a.sequenceNumber - b.sequenceNumber);
  let expectedPrevHash = GENESIS_EVENT_HASH;
  let expectedSeq = 1;

  for (const evt of sorted) {
    if (evt.sequenceNumber !== expectedSeq) {
      return {
        valid: false,
        checkedCount: expectedSeq - 1,
        brokenAtSequence: evt.sequenceNumber,
        reason: `Expected sequence ${expectedSeq}, found ${evt.sequenceNumber}`,
      };
    }

    if (evt.previousEventHash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: expectedSeq - 1,
        brokenAtSequence: evt.sequenceNumber,
        reason: `Previous hash mismatch at sequence ${evt.sequenceNumber}`,
      };
    }

    const isoTs =
      evt.timestamp instanceof Date
        ? evt.timestamp.toISOString()
        : new Date(evt.timestamp).toISOString();

    const recomputed = computeEventHash({
      sampleId: evt.sampleId,
      sequenceNumber: evt.sequenceNumber,
      eventType: evt.eventType,
      lifecycleStage: evt.lifecycleStage,
      actorUserId: evt.actorUserId,
      previousCustodianId: evt.previousCustodianId,
      newCustodianId: evt.newCustodianId,
      fromOrgId: evt.fromOrgId,
      toOrgId: evt.toOrgId,
      timestamp: isoTs,
      location: evt.location,
      evidenceIds: evt.evidenceIds ?? [],
      previousEventHash: evt.previousEventHash,
      correctsEventId: evt.correctsEventId,
      payloadJson: evt.payloadJson,
    });

    if (recomputed !== evt.currentEventHash) {
      return {
        valid: false,
        checkedCount: expectedSeq - 1,
        brokenAtSequence: evt.sequenceNumber,
        reason: `Hash recomputation mismatch at sequence ${evt.sequenceNumber}`,
      };
    }

    expectedPrevHash = evt.currentEventHash;
    expectedSeq += 1;
  }

  return {
    valid: true,
    checkedCount: sorted.length,
  };
}
