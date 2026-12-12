import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { appendSampleEvent } from "@/lib/custody/events";
import { recordAuditLog } from "@/lib/audit";
import { canAccessSampleForOrg } from "@/lib/rbac";

const resolveSchema = z.object({
  resolutionStatus: z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]),
  resolutionNotes: z.string().min(4).max(1000),
  restoreSealIntact: z.boolean().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("incident:resolve");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const parsed = resolveSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid resolution payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const incident = await prisma.errorIncident.findUnique({
    where: { id },
    include: {
      sample: {
        include: { transfers: { select: { fromOrgId: true, toOrgId: true } } },
      },
    },
  });
  if (!incident) {
    return NextResponse.json({ error: "Incident not found" }, { status: 404 });
  }

  // An incident tied to a sample is resolvable by any organisation that may
  // handle that sample. One with no sample belongs to the organisation that
  // raised it. An incident with neither is admin-only: previously a null
  // organisationId skipped the check and any organisation could resolve it.
  if (auth.user.role !== "PLATFORM_ADMIN") {
    const allowed = incident.sample
      ? canAccessSampleForOrg({
          role: auth.user.role,
          userOrgId: auth.user.organisationId,
          sampleCollectionOrgId: incident.sample.collectionOrgId,
          sampleCurrentOrgId: incident.sample.currentOrgId,
          involvedOrgIds: incident.sample.transfers.flatMap((t) => [
            t.fromOrgId,
            t.toOrgId,
          ]),
        })
      : incident.organisationId === auth.user.organisationId;
    if (!allowed) {
      return NextResponse.json(
        { error: "Forbidden for this organisation" },
        { status: 403 }
      );
    }
  }

  // Marking a broken seal as intact again overrides the BROKEN_SEAL rule, so it
  // is limited to platform admins and to incidents that were about the seal.
  if (parsed.data.restoreSealIntact) {
    if (auth.user.role !== "PLATFORM_ADMIN") {
      return NextResponse.json(
        { error: "Only a platform admin may restore a sample's seal status" },
        { status: 403 }
      );
    }
    if (incident.errorType !== "BROKEN_SEAL") {
      return NextResponse.json(
        { error: "restoreSealIntact applies only to BROKEN_SEAL incidents" },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.errorIncident.update({
      where: { id: incident.id },
      data: {
        resolutionStatus: parsed.data.resolutionStatus,
        resolutionNotes: parsed.data.resolutionNotes,
        resolvedByUserId: auth.user.userId,
        resolvedAt:
          parsed.data.resolutionStatus === "RESOLVED" ||
          parsed.data.resolutionStatus === "DISMISSED"
            ? new Date()
            : null,
      },
    });

    if (
      incident.sample &&
      parsed.data.restoreSealIntact &&
      parsed.data.resolutionStatus === "RESOLVED"
    ) {
      await tx.sample.update({
        where: { id: incident.sample.id },
        data: { sealIntact: true },
      });
    }

    if (incident.sampleId && incident.sample) {
      await appendSampleEvent(tx, {
        sampleId: incident.sampleId,
        eventType: "INCIDENT_RESOLVED",
        lifecycleStage: incident.sample.currentStage,
        actorUserId: auth.user.userId,
        fromOrgId: auth.user.organisationId,
        toOrgId: auth.user.organisationId,
        payloadJson: {
          incidentId: incident.id,
          errorType: incident.errorType,
          resolutionStatus: parsed.data.resolutionStatus,
          resolutionNotes: parsed.data.resolutionNotes,
        },
      });
    }

    return res;
  });

  await recordAuditLog({
    actorUserId: auth.user.userId,
    organisationId: auth.user.organisationId,
    action: "INCIDENT_UPDATED",
    resourceType: "ErrorIncident",
    resourceId: updated.id,
    outcome: "SUCCESS",
    details: { resolutionStatus: parsed.data.resolutionStatus },
  });

  return NextResponse.json({ incident: updated });
}
