import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { LifecycleStage } from "@prisma/client";
import { requireApiPermission } from "@/lib/auth";
import {
  assertSampleAccess,
  canAccessSampleForOrg,
  canAdvanceStage,
  involvedOrgIdsOf,
  loadSampleAccessContext,
  openReceivingOrgIds,
  STAGE_ACTOR_LABEL,
  STAGE_PERMISSION,
} from "@/lib/rbac";
import { advanceSampleStage, getDigitalTwin } from "@/lib/samples/service";
import { prisma } from "@/lib/db";

const transitionSchema = z.object({
  targetStage: z.nativeEnum(LifecycleStage),
  location: z.string().max(160).optional(),
  sealId: z.string().max(64).optional(),
  notes: z.string().max(500).optional(),
});

// STAGE_PERMISSION lives in @/lib/rbac so the sample page offers the same rule.

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const twin = await getDigitalTwin(id, "INTERNAL");
  if (!twin || twin.scope !== "INTERNAL") {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }

  // Carriers count as parties (read access to samples they carried).
  const access = await loadSampleAccessContext(prisma, twin.sample.id);
  const involvedOrgIds = access ? involvedOrgIdsOf(access.transfers) : [];
  const allowed = canAccessSampleForOrg({
    role: auth.user.role,
    userOrgId: auth.user.organisationId,
    sampleCollectionOrgId: twin.sample.collectionOrgId,
    sampleCurrentOrgId: twin.sample.currentOrgId,
    involvedOrgIds,
  });
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json(twin);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const parsed = transitionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid transition payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const requiredPermission =
    STAGE_PERMISSION[parsed.data.targetStage as keyof typeof STAGE_PERMISSION];
  if (!requiredPermission) {
    return NextResponse.json(
      { error: `Stage ${parsed.data.targetStage} cannot be set directly` },
      { status: 422 }
    );
  }

  const auth = await requireApiPermission(requiredPermission);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;

  const sample = await loadSampleAccessContext(prisma, id);
  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }
  if (!assertSampleAccess(auth.user, sample)) {
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this sample" },
      { status: 403 }
    );
  }

  // Each stage belongs to one role at one organisation: the holder of the
  // sample, or for receipt the lab the open handover is addressed to.
  if (
    !canAdvanceStage(
      auth.user,
      parsed.data.targetStage,
      sample.currentOrgId ?? sample.collectionOrgId,
      openReceivingOrgIds(sample.transfers)
    )
  ) {
    const who = STAGE_ACTOR_LABEL[parsed.data.targetStage as keyof typeof STAGE_ACTOR_LABEL];
    return NextResponse.json(
      {
        error: `Forbidden: ${parsed.data.targetStage} is done by ${who ?? "another role"}, not by your organisation or role`,
      },
      { status: 403 }
    );
  }

  if (
    parsed.data.targetStage === "RECEIVED" &&
    sample.currentStage !== "IN_TRANSIT" &&
    auth.user.role !== "PLATFORM_ADMIN"
  ) {
    return NextResponse.json(
      { error: "This sample is waiting for the courier to pick it up. Receive it once it is in transit." },
      { status: 409 }
    );
  }

  const result = await advanceSampleStage({
    sampleId: sample.id,
    targetStage: parsed.data.targetStage,
    actorUserId: auth.user.userId,
    actorOrgId: auth.user.organisationId,
    location: parsed.data.location,
    sealId: parsed.data.sealId,
    notes: parsed.data.notes,
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        rule: "rule" in result ? result.rule : undefined,
        incident: "incident" in result ? result.incident : undefined,
      },
      { status: result.status }
    );
  }

  return NextResponse.json({ sample: result.sample, event: result.event });
}
