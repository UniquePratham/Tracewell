import { NextRequest, NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { signCapabilityToken } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { canAccessSampleForOrg } from "@/lib/rbac";

export const runtime = "nodejs";

const CAPABILITY_TTL_SECONDS = 180;

function getClientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("evidence:read");
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: "Evidence ID is required" },
      { status: 400 }
    );
  }

  const evidence = await prisma.evidence.findUnique({
    where: { id },
    select: {
      id: true,
      sampleId: true,
      sample: {
        select: {
          collectionOrgId: true,
          currentOrgId: true,
          transfers: {
            select: {
              fromOrgId: true,
              toOrgId: true,
            },
          },
        },
      },
    },
  });

  if (!evidence) {
    return NextResponse.json({ error: "Evidence not found" }, { status: 404 });
  }

  const involvedOrgIds = evidence.sample.transfers.flatMap((t) => [
    t.fromOrgId,
    t.toOrgId,
  ]);
  const allowed = canAccessSampleForOrg({
    role: user.role,
    userOrgId: user.organisationId,
    sampleCollectionOrgId: evidence.sample.collectionOrgId,
    sampleCurrentOrgId: evidence.sample.currentOrgId,
    involvedOrgIds,
  });

  if (!allowed) {
    await recordAuditLog({
      actorUserId: user.userId,
      organisationId: user.organisationId,
      action: "EVIDENCE_LINK_CREATE",
      resourceType: "Evidence",
      resourceId: evidence.id,
      outcome: "BLOCKED",
      ipAddress: getClientIp(request),
      details: {
        sampleId: evidence.sampleId,
        reason: "Organisation lacks access to sample evidence",
      },
    });
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this evidence" },
      { status: 403 }
    );
  }

  const token = signCapabilityToken(
    { sub: id, userId: user.userId },
    getServerEnv().CAPABILITY_SIGNING_SECRET,
    CAPABILITY_TTL_SECONDS
  );

  const url = `/api/evidence/${encodeURIComponent(id)}/download?token=${encodeURIComponent(token)}`;
  const expiresAt = new Date(
    Date.now() + CAPABILITY_TTL_SECONDS * 1000
  ).toISOString();

  await recordAuditLog({
    actorUserId: user.userId,
    organisationId: user.organisationId,
    action: "EVIDENCE_LINK_CREATE",
    resourceType: "Evidence",
    resourceId: evidence.id,
    outcome: "SUCCESS",
    ipAddress: getClientIp(request),
    details: {
      sampleId: evidence.sampleId,
      expiresInSeconds: CAPABILITY_TTL_SECONDS,
    },
  });

  return NextResponse.json({
    evidenceId: evidence.id,
    url,
    expiresInSeconds: CAPABILITY_TTL_SECONDS,
    expiresAt,
  });
}
