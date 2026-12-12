import { NextRequest, NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission, type SessionUser } from "@/lib/auth";
import {
  sha256Hex,
  verifyCapabilityToken,
  type CapabilityPayload,
} from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { canAccessSampleForOrg } from "@/lib/rbac";
import { getStorageProvider } from "@/lib/storage";

export const runtime = "nodejs";

function getClientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: "Evidence ID is required" },
      { status: 400 }
    );
  }

  const token = request.nextUrl.searchParams.get("token");
  let sessionUser: SessionUser | null = null;
  let actorUserId: string | null = null;
  let actorOrgId: string | null = null;
  let viaCapabilityToken = false;

  if (token) {
    const payload = verifyCapabilityToken<CapabilityPayload>(
      token,
      getServerEnv().CAPABILITY_SIGNING_SECRET
    );
    if (!payload || payload.sub !== id) {
      await recordAuditLog({
        actorUserId: payload?.userId ?? null,
        action: "EVIDENCE_DOWNLOAD",
        resourceType: "Evidence",
        resourceId: id,
        outcome: "BLOCKED",
        ipAddress: getClientIp(request),
        details: { reason: "Invalid or expired capability token" },
      });
      return NextResponse.json(
        { error: "Invalid or expired capability token" },
        { status: 401 }
      );
    }
    viaCapabilityToken = true;
    actorUserId = typeof payload.userId === "string" ? payload.userId : null;
  } else {
    const auth = await requireApiPermission("evidence:read");
    if (auth.errorResponse) return auth.errorResponse;
    sessionUser = auth.user;
    actorUserId = auth.user.userId;
    actorOrgId = auth.user.organisationId;
  }

  const evidence = await prisma.evidence.findUnique({
    where: { id },
    select: {
      id: true,
      sampleId: true,
      mimeType: true,
      sha256: true,
      storageKey: true,
      encryptionIv: true,
      encryptionTag: true,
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

  if (sessionUser) {
    const involvedOrgIds = evidence.sample.transfers.flatMap((t) => [
      t.fromOrgId,
      t.toOrgId,
    ]);
    const allowed = canAccessSampleForOrg({
      role: sessionUser.role,
      userOrgId: sessionUser.organisationId,
      sampleCollectionOrgId: evidence.sample.collectionOrgId,
      sampleCurrentOrgId: evidence.sample.currentOrgId,
      involvedOrgIds,
    });
    if (!allowed) {
      await recordAuditLog({
        actorUserId: sessionUser.userId,
        organisationId: sessionUser.organisationId,
        action: "EVIDENCE_DOWNLOAD",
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
        {
          error: "Forbidden: organisation does not have access to this evidence",
        },
        { status: 403 }
      );
    }
  }

  let plaintext: Buffer;
  try {
    plaintext = await getStorageProvider().getDecrypted(
      evidence.storageKey,
      evidence.encryptionIv,
      evidence.encryptionTag
    );
  } catch (error) {
    await recordAuditLog({
      actorUserId,
      organisationId: actorOrgId,
      action: "EVIDENCE_DOWNLOAD",
      resourceType: "Evidence",
      resourceId: evidence.id,
      outcome: "FAILURE",
      ipAddress: getClientIp(request),
      details: {
        sampleId: evidence.sampleId,
        viaCapabilityToken,
        error: error instanceof Error ? error.message : "Decryption failed",
      },
    });
    return NextResponse.json(
      { error: "Failed to retrieve or decrypt evidence object" },
      { status: 500 }
    );
  }

  const computedSha256 = sha256Hex(plaintext);
  if (computedSha256 !== evidence.sha256) {
    await recordAuditLog({
      actorUserId,
      organisationId: actorOrgId,
      action: "EVIDENCE_DOWNLOAD",
      resourceType: "Evidence",
      resourceId: evidence.id,
      outcome: "FAILURE",
      ipAddress: getClientIp(request),
      details: {
        error: "EVIDENCE_HASH_MISMATCH",
        expectedSha256: evidence.sha256,
        computedSha256,
      },
    });
    return NextResponse.json(
      {
        error: "EVIDENCE_HASH_MISMATCH",
        message:
          "Decrypted evidence SHA-256 digest does not match recorded digest",
        expectedSha256: evidence.sha256,
        actualSha256: computedSha256,
      },
      { status: 409 }
    );
  }

  await recordAuditLog({
    actorUserId,
    organisationId: actorOrgId,
    action: "EVIDENCE_DOWNLOAD",
    resourceType: "Evidence",
    resourceId: evidence.id,
    outcome: "SUCCESS",
    ipAddress: getClientIp(request),
    details: {
      sampleId: evidence.sampleId,
      viaCapabilityToken,
      sha256: evidence.sha256,
    },
  });

  return new NextResponse(new Uint8Array(plaintext), {
    headers: {
      "Content-Type": evidence.mimeType,
      "X-Evidence-Sha256": evidence.sha256,
      "Cache-Control": "no-store",
      // Evidence is user-supplied bytes. Without these a crafted HTML or SVG
      // upload would execute in the app's origin when opened directly.
      "Content-Disposition": "attachment",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
