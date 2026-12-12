import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { canAccessSampleForOrg } from "@/lib/rbac";
import { appendSampleEvent } from "@/lib/custody/events";
import { recordAuditLog } from "@/lib/audit";
import { sampleRefWhere } from "@/lib/sample-code";

const correctionSchema = z.object({
  correctsEventId: z.string().min(1),
  reason: z.string().min(5).max(500),
  correctedFields: z.record(z.unknown()).default({}),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("incident:resolve");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const parsed = correctionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid correction payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const sample = await prisma.sample.findFirst({
    where: sampleRefWhere(id),
    include: { transfers: { select: { fromOrgId: true, toOrgId: true } } },
  });
  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }

  const allowed = canAccessSampleForOrg({
    role: auth.user.role,
    userOrgId: auth.user.organisationId,
    sampleCollectionOrgId: sample.collectionOrgId,
    sampleCurrentOrgId: sample.currentOrgId,
    involvedOrgIds: sample.transfers.flatMap((t) => [t.fromOrgId, t.toOrgId]),
  });
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const targetEvent = await prisma.sampleEvent.findFirst({
    where: { id: parsed.data.correctsEventId, sampleId: sample.id },
  });
  if (!targetEvent) {
    return NextResponse.json(
      { error: "Referenced event does not belong to this sample" },
      { status: 404 }
    );
  }

  const correctionEvent = await prisma.$transaction(async (tx) => {
    return appendSampleEvent(tx, {
      sampleId: sample.id,
      eventType: "CORRECTION",
      lifecycleStage: sample.currentStage,
      actorUserId: auth.user.userId,
      fromOrgId: auth.user.organisationId,
      toOrgId: auth.user.organisationId,
      correctsEventId: targetEvent.id,
      payloadJson: {
        reason: parsed.data.reason,
        correctedFields: parsed.data.correctedFields,
        originalSequenceNumber: targetEvent.sequenceNumber,
      },
    });
  });

  await recordAuditLog({
    actorUserId: auth.user.userId,
    organisationId: auth.user.organisationId,
    action: "EVENT_CORRECTION_APPENDED",
    resourceType: "SampleEvent",
    resourceId: correctionEvent.id,
    outcome: "SUCCESS",
    details: { sampleId: sample.id, correctsEventId: targetEvent.id },
  });

  return NextResponse.json({ correctionEvent }, { status: 201 });
}
