import { prisma } from "@/lib/db";
import { generateOpaqueToken } from "@/lib/crypto";
import { appendSampleEvent } from "@/lib/custody/events";
import {
  evaluateBrokenSeal,
  evaluateSampleIdMismatch,
  evaluateUnauthorisedOrganisation,
} from "@/lib/errors/rules";
import { recordBlockedIncident } from "@/lib/errors/engine";
import { enqueueOutboxJob, kickOutboxWorker } from "@/lib/sethu/outbox";
import { recordAuditLog } from "@/lib/audit";
import { buildTransferQrPayload, generateQrDataUrl } from "@/lib/samples/qr";
import { sampleRefWhere } from "@/lib/sample-code";

export async function initiateCustodyTransfer(params: {
  sampleId: string;
  initiatedByUserId: string;
  fromOrgId: string;
  toOrgId: string;
  expiresInHours?: number;
  notes?: string;
}) {
  const [sample, toOrg] = await Promise.all([
    prisma.sample.findFirst({
      where: sampleRefWhere(params.sampleId),
      include: { sampleType: true },
    }),
    prisma.organisation.findUnique({ where: { id: params.toOrgId } }),
  ]);

  if (!sample) {
    return { ok: false as const, status: 404, error: "Sample not found" };
  }
  if (!toOrg) {
    return {
      ok: false as const,
      status: 404,
      error: "Receiving organisation not found",
    };
  }

  const allowedSeq = (sample.sampleType.allowedOrgSequence ?? []) as string[];
  const orgCheck = evaluateUnauthorisedOrganisation({
    orgId: toOrg.id,
    orgCode: toOrg.code,
    orgType: toOrg.orgType,
    isActive: toOrg.isActive,
    isAuthorised: toOrg.isAuthorised,
    allowedOrgTypes: allowedSeq as never,
  });

  if (!orgCheck.ok) {
    const incident = await recordBlockedIncident(prisma, {
      sampleId: sample.id,
      organisationId: toOrg.id,
      workflowStage: sample.currentStage,
      actorUserId: params.initiatedByUserId,
      ruleResult: orgCheck,
    });
    return {
      ok: false as const,
      status: 403,
      error: orgCheck.whatWentWrong,
      rule: orgCheck,
      incident,
    };
  }

  if (
    !["SEALED", "RECEIVED", "VERIFIED", "TESTED"].includes(sample.currentStage)
  ) {
    return {
      ok: false as const,
      status: 422,
      error: `Sample must be SEALED (or post-reception) before initiating transfer. Current stage: ${sample.currentStage}`,
    };
  }

  const existingPending = await prisma.custodyTransfer.findFirst({
    where: { sampleId: sample.id, status: "PENDING" },
  });
  if (existingPending) {
    return {
      ok: false as const,
      status: 409,
      error: `Pending transfer ${existingPending.transferRef} already exists for this sample`,
    };
  }

  const transferRef = `TRF-${Date.now().toString(36).toUpperCase()}`;
  const transferQrToken = generateOpaqueToken("twt", 16);
  const expiresAt = new Date(
    Date.now() + (params.expiresInHours ?? 24) * 3600 * 1000
  );

  const transfer = await prisma.$transaction(async (tx) => {
    const trf = await tx.custodyTransfer.create({
      data: {
        transferRef,
        transferQrToken,
        sampleId: sample.id,
        initiatedByUserId: params.initiatedByUserId,
        fromOrgId: params.fromOrgId,
        toOrgId: toOrg.id,
        expectedSampleCode: sample.sampleCode,
        expectedSealId: sample.sealId,
        status: "PENDING",
        expiresAt,
        notes: params.notes ?? null,
      },
      include: { fromOrg: true, toOrg: true, sample: true },
    });

    await tx.transferAcknowledgement.create({
      data: {
        transferId: trf.id,
        actorUserId: params.initiatedByUserId,
        actorOrgId: params.fromOrgId,
        partyRole: "SENDER",
        decision: "INITIATED",
        scannedSampleCode: sample.sampleCode,
        scannedSealId: sample.sealId,
        sealMatches: true,
        sampleMatches: true,
        remarks: params.notes ?? "Sender initiated handover",
      },
    });

    const nextStage =
      sample.currentStage === "SEALED" ? "DISPATCHED" : sample.currentStage;
    await tx.sample.update({
      where: { id: sample.id },
      data: { currentStage: nextStage },
    });

    await appendSampleEvent(tx, {
      sampleId: sample.id,
      eventType: "TRANSFER_INITIATED",
      lifecycleStage: nextStage,
      actorUserId: params.initiatedByUserId,
      previousCustodianId: sample.currentCustodianId,
      newCustodianId: sample.currentCustodianId, // Custody does NOT change yet!
      fromOrgId: params.fromOrgId,
      toOrgId: toOrg.id,
      payloadJson: {
        transferId: trf.id,
        transferRef: trf.transferRef,
        expectedSealId: sample.sealId,
      },
    });

    return trf;
  });

  const qrPayload = buildTransferQrPayload(transfer.transferQrToken);
  const qrDataUrl = await generateQrDataUrl(qrPayload);

  return { ok: true as const, transfer, qrPayload, qrDataUrl };
}

export async function acknowledgeCustodyTransfer(params: {
  transferId: string;
  actorUserId: string;
  actorOrgId: string;
  partyRole: "TRANSPORT" | "RECEIVER";
  decision: "CARRIER_PICKUP" | "ACCEPTED" | "REJECTED" | "DISPUTED";
  scannedSampleCode: string;
  scannedSealId?: string;
  sealIntact: boolean;
  remarks?: string;
  location?: string;
}) {
  const transfer = await prisma.custodyTransfer.findFirst({
    where: {
      OR: [
        { id: params.transferId },
        { transferRef: params.transferId },
        { transferQrToken: params.transferId },
      ],
    },
    include: {
      sample: { include: { sethuAsset: true } },
      toOrg: { include: { dids: { where: { isActive: true }, take: 1 } } },
      fromOrg: { include: { dids: { where: { isActive: true }, take: 1 } } },
    },
  });

  if (!transfer) {
    return { ok: false as const, status: 404, error: "Transfer not found" };
  }

  if (transfer.status !== "PENDING") {
    return {
      ok: false as const,
      status: 409,
      error: `Transfer ${transfer.transferRef} is already ${transfer.status}`,
    };
  }

  if (transfer.expiresAt < new Date()) {
    await prisma.custodyTransfer.update({
      where: { id: transfer.id },
      data: { status: "EXPIRED" },
    });
    return {
      ok: false as const,
      status: 410,
      error: `Transfer ${transfer.transferRef} has expired`,
    };
  }

  // Transport carrier pickup acknowledgement transitions sample to IN_TRANSIT without final receiver custody transfer
  if (params.partyRole === "TRANSPORT" && params.decision === "CARRIER_PICKUP") {
    const mismatch = evaluateSampleIdMismatch(
      transfer.expectedSampleCode,
      params.scannedSampleCode
    );
    if (!mismatch.ok) {
      const incident = await prisma.$transaction(async (tx) => {
        const inc = await recordBlockedIncident(tx, {
          sampleId: transfer.sampleId,
          transferId: transfer.id,
          organisationId: params.actorOrgId,
          workflowStage: transfer.sample.currentStage,
          actorUserId: params.actorUserId,
          ruleResult: mismatch,
        });
        await appendSampleEvent(tx, {
          sampleId: transfer.sampleId,
          eventType: "INCIDENT_BLOCKED",
          lifecycleStage: transfer.sample.currentStage,
          actorUserId: params.actorUserId,
          fromOrgId: params.actorOrgId,
          toOrgId: params.actorOrgId,
          location: params.location ?? null,
          payloadJson: {
            transferRef: transfer.transferRef,
            errorType: mismatch.errorType,
            incidentId: inc.id,
          },
        });
        return inc;
      });
      return {
        ok: false as const,
        status: 422,
        error: mismatch.whatWentWrong,
        rule: mismatch,
        incident,
      };
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.transferAcknowledgement.create({
        data: {
          transferId: transfer.id,
          actorUserId: params.actorUserId,
          actorOrgId: params.actorOrgId,
          partyRole: "TRANSPORT",
          decision: "CARRIER_PICKUP",
          scannedSampleCode: params.scannedSampleCode,
          scannedSealId: params.scannedSealId ?? null,
          sealMatches: true,
          sampleMatches: true,
          remarks: params.remarks ?? "Transport picked up sealed sample",
        },
      });
      await tx.sample.update({
        where: { id: transfer.sampleId },
        data: {
          currentStage: "IN_TRANSIT",
          currentCustodianId: params.actorUserId,
        },
      });
      await appendSampleEvent(tx, {
        sampleId: transfer.sampleId,
        eventType: "IN_TRANSIT",
        lifecycleStage: "IN_TRANSIT",
        actorUserId: params.actorUserId,
        previousCustodianId: transfer.sample.currentCustodianId,
        newCustodianId: params.actorUserId,
        fromOrgId: transfer.fromOrgId,
        toOrgId: params.actorOrgId,
        location: params.location ?? "In Transit",
        payloadJson: { transferRef: transfer.transferRef },
      });
      return transfer;
    });
    return { ok: true as const, transfer: updated };
  }

  // Receiver must belong to the designated receiving organisation (Error 7)
  if (
    params.partyRole === "RECEIVER" &&
    params.actorOrgId !== transfer.toOrgId
  ) {
    const unauth = evaluateUnauthorisedOrganisation({
      orgId: params.actorOrgId,
      orgCode: params.actorOrgId,
      orgType: "LABORATORY",
      isActive: true,
      isAuthorised: false,
    });
    if (!unauth.ok) {
      const incident = await recordBlockedIncident(prisma, {
        sampleId: transfer.sampleId,
        transferId: transfer.id,
        organisationId: params.actorOrgId,
        workflowStage: transfer.sample.currentStage,
        actorUserId: params.actorUserId,
        ruleResult: unauth,
      });
      return {
        ok: false as const,
        status: 403,
        error: `Receiving organisation mismatch: transfer ${transfer.transferRef} is addressed to ${transfer.toOrg.code}`,
        rule: unauth,
        incident,
      };
    }
  }

  // Receiver decision: check Error 1 (Sample ID Mismatch) & Error 4 (Broken Seal) on ACCEPT
  const sampleMatches =
    transfer.expectedSampleCode.trim().toUpperCase() ===
    params.scannedSampleCode.trim().toUpperCase();
  const sealCheck = evaluateBrokenSeal({
    expectedSealId: transfer.expectedSealId,
    observedSealId: params.scannedSealId,
    sealIntact: params.sealIntact,
  });
  // Record what was actually observed, not a constant. A rejected handover with
  // a mismatched seal must not be stored as sealMatches: true.
  const sealMatches = sealCheck.ok;

  if (params.decision === "ACCEPTED") {
    const idCheck = evaluateSampleIdMismatch(
      transfer.expectedSampleCode,
      params.scannedSampleCode
    );
    if (!idCheck.ok) {
      const incident = await prisma.$transaction(async (tx) => {
        const inc = await recordBlockedIncident(tx, {
          sampleId: transfer.sampleId,
          transferId: transfer.id,
          organisationId: params.actorOrgId,
          workflowStage: transfer.sample.currentStage,
          actorUserId: params.actorUserId,
          ruleResult: idCheck,
        });
        await appendSampleEvent(tx, {
          sampleId: transfer.sampleId,
          eventType: "INCIDENT_BLOCKED",
          lifecycleStage: transfer.sample.currentStage,
          actorUserId: params.actorUserId,
          fromOrgId: params.actorOrgId,
          toOrgId: params.actorOrgId,
          location: params.location ?? null,
          payloadJson: {
            transferRef: transfer.transferRef,
            expectedSampleCode: transfer.expectedSampleCode,
            scannedSampleCode: params.scannedSampleCode,
            incidentId: inc.id,
          },
        });
        return inc;
      });
      return {
        ok: false as const,
        status: 422,
        error: idCheck.whatWentWrong,
        rule: idCheck,
        incident,
      };
    }

    if (!sealCheck.ok) {
      const incident = await prisma.$transaction(async (tx) => {
        await tx.sample.update({
          where: { id: transfer.sampleId },
          data: { sealIntact: false },
        });
        const inc = await recordBlockedIncident(tx, {
          sampleId: transfer.sampleId,
          transferId: transfer.id,
          organisationId: params.actorOrgId,
          workflowStage: transfer.sample.currentStage,
          actorUserId: params.actorUserId,
          ruleResult: sealCheck,
        });
        await appendSampleEvent(tx, {
          sampleId: transfer.sampleId,
          eventType: "INCIDENT_BLOCKED",
          lifecycleStage: transfer.sample.currentStage,
          actorUserId: params.actorUserId,
          fromOrgId: params.actorOrgId,
          toOrgId: params.actorOrgId,
          location: params.location ?? null,
          payloadJson: {
            transferRef: transfer.transferRef,
            errorType: sealCheck.errorType,
            incidentId: inc.id,
          },
        });
        return inc;
      });
      return {
        ok: false as const,
        status: 422,
        error: sealCheck.whatWentWrong,
        rule: sealCheck,
        incident,
      };
    }

    const receiverDid = transfer.toOrg.dids[0]?.did ?? null;
    const senderDid =
      transfer.sample.sethuAsset?.currentOwnerDid ??
      transfer.fromOrg.dids[0]?.did ??
      null;

    const accepted = await prisma.$transaction(async (tx) => {
      const trf = await tx.custodyTransfer.update({
        where: { id: transfer.id },
        data: {
          status: "ACCEPTED",
          sethuTransferStatus:
            transfer.sample.sethuAsset && receiverDid
              ? "QUEUED"
              : "NOT_STARTED",
        },
      });

      await tx.transferAcknowledgement.create({
        data: {
          transferId: transfer.id,
          actorUserId: params.actorUserId,
          actorOrgId: params.actorOrgId,
          partyRole: "RECEIVER",
          decision: "ACCEPTED",
          scannedSampleCode: params.scannedSampleCode,
          scannedSealId: params.scannedSealId ?? null,
          sealMatches,
          sampleMatches: true,
          remarks: params.remarks ?? "Two-party handover accepted",
        },
      });

      await tx.sample.update({
        where: { id: transfer.sampleId },
        data: {
          currentStage: "RECEIVED",
          currentCustodianId: params.actorUserId,
          currentOrgId: transfer.toOrgId,
        },
      });

      await appendSampleEvent(tx, {
        sampleId: transfer.sampleId,
        eventType: "RECEIVED",
        lifecycleStage: "RECEIVED",
        actorUserId: params.actorUserId,
        previousCustodianId: transfer.sample.currentCustodianId,
        newCustodianId: params.actorUserId,
        fromOrgId: transfer.fromOrgId,
        toOrgId: transfer.toOrgId,
        location: params.location ?? transfer.toOrg.name,
        payloadJson: {
          transferRef: transfer.transferRef,
          twoPartyAck: true,
          scannedSealId: params.scannedSealId ?? null,
        },
      });

      if (transfer.sample.sethuAsset && receiverDid) {
        await enqueueOutboxJob(tx, {
          jobType: "TRANSFER_ASSET",
          dedupeKey: `transfer-asset:${transfer.id}`,
          sampleId: transfer.sampleId,
          payload: {
            transferId: transfer.id,
            asset_id: transfer.sample.sethuAsset.sethuAssetId,
            new_owner_did: receiverDid,
            expected_owner_did: senderDid ?? undefined,
          },
        });
      }

      return trf;
    });

    if (transfer.sample.sethuAsset && receiverDid) {
      kickOutboxWorker();
    }

    await recordAuditLog({
      actorUserId: params.actorUserId,
      organisationId: params.actorOrgId,
      action: "TRANSFER_ACCEPTED",
      resourceType: "CustodyTransfer",
      resourceId: accepted.id,
      outcome: "SUCCESS",
    });

    return { ok: true as const, transfer: accepted };
  }

  // REJECTED or DISPUTED: custody does NOT move to receiver
  const finalStatus = params.decision === "REJECTED" ? "REJECTED" : "DISPUTED";
  const updated = await prisma.$transaction(async (tx) => {
    const trf = await tx.custodyTransfer.update({
      where: { id: transfer.id },
      data: { status: finalStatus },
    });

    await tx.transferAcknowledgement.create({
      data: {
        transferId: transfer.id,
        actorUserId: params.actorUserId,
        actorOrgId: params.actorOrgId,
        partyRole: "RECEIVER",
        decision: params.decision,
        scannedSampleCode: params.scannedSampleCode,
        scannedSealId: params.scannedSealId ?? null,
        sealMatches,
        sampleMatches,
        remarks: params.remarks ?? `Transfer ${finalStatus.toLowerCase()}`,
      },
    });

    await appendSampleEvent(tx, {
      sampleId: transfer.sampleId,
      eventType: `TRANSFER_${finalStatus}`,
      lifecycleStage: transfer.sample.currentStage,
      actorUserId: params.actorUserId,
      fromOrgId: transfer.fromOrgId,
      toOrgId: params.actorOrgId,
      location: params.location ?? null,
      payloadJson: {
        transferRef: transfer.transferRef,
        decision: finalStatus,
        remarks: params.remarks ?? null,
      },
    });

    return trf;
  });

  return { ok: true as const, transfer: updated };
}
