import crypto from "node:crypto";
import path from "node:path";
import { EvidenceType, LifecycleStage } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { requireApiPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessSampleForOrg } from "@/lib/rbac";
import { getStorageProvider } from "@/lib/storage";

export const runtime = "nodejs";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MiB

/**
 * Evidence is served back to browsers, so only formats that cannot execute
 * script in the app's origin are accepted. Anything else is stored as an
 * opaque binary and forced to download.
 */
const ALLOWED_MIME_PREFIXES = ["image/", "audio/", "video/", "text/plain"];
const ALLOWED_MIME_EXACT = new Set([
  "application/pdf",
  "application/json",
  "application/octet-stream",
  "application/zip",
  "text/csv",
]);
const BLOCKED_MIME = new Set([
  "image/svg+xml",
  "text/html",
  "application/xhtml+xml",
  "text/xml",
  "application/xml",
]);

function isAllowedMime(mime: string): boolean {
  const normalized = mime.split(";")[0].trim().toLowerCase();
  if (BLOCKED_MIME.has(normalized)) return false;
  if (ALLOWED_MIME_EXACT.has(normalized)) return true;
  return ALLOWED_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

const uploadFieldsSchema = z.object({
  sampleId: z.string().trim().min(1, "sampleId is required"),
  evidenceType: z.nativeEnum(EvidenceType),
  title: z.string().trim().min(1, "title is required").max(200),
  isSimulated: z.enum(["true", "false"]).optional(),
  lifecycleStage: z.nativeEnum(LifecycleStage).optional(),
});

function getClientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip")?.trim() || null;
}

function buildSafeStorageKey(sampleId: string, originalName: string): string {
  const baseName =
    path.posix
      .basename(originalName.replace(/\\/g, "/"))
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, 80) || "evidence.bin";
  return `samples/${sampleId}/${crypto.randomUUID()}-${baseName}.enc`;
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("evidence:upload");
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart/form-data payload" },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (
    !file ||
    typeof file === "string" ||
    typeof (file as Blob).arrayBuffer !== "function"
  ) {
    return NextResponse.json(
      { error: "Missing required file field" },
      { status: 400 }
    );
  }

  if (file.size <= 0) {
    return NextResponse.json(
      { error: "Uploaded file cannot be empty" },
      { status: 400 }
    );
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File exceeds maximum upload size of 10 MiB" },
      { status: 413 }
    );
  }

  const rawIsSimulated = formData.get("isSimulated");
  const rawLifecycleStage = formData.get("lifecycleStage");

  const parsed = uploadFieldsSchema.safeParse({
    sampleId: formData.get("sampleId"),
    evidenceType: formData.get("evidenceType"),
    title: formData.get("title"),
    isSimulated:
      typeof rawIsSimulated === "string" && rawIsSimulated.trim() !== ""
        ? rawIsSimulated.trim()
        : undefined,
    lifecycleStage:
      typeof rawLifecycleStage === "string" && rawLifecycleStage.trim() !== ""
        ? rawLifecycleStage.trim()
        : undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid upload metadata", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const sample = await prisma.sample.findUnique({
    where: { id: parsed.data.sampleId },
    select: {
      id: true,
      collectionOrgId: true,
      currentOrgId: true,
      transfers: {
        select: {
          fromOrgId: true,
          toOrgId: true,
        },
      },
    },
  });

  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }

  const involvedOrgIds = sample.transfers.flatMap((t) => [
    t.fromOrgId,
    t.toOrgId,
  ]);
  const allowed = canAccessSampleForOrg({
    role: user.role,
    userOrgId: user.organisationId,
    sampleCollectionOrgId: sample.collectionOrgId,
    sampleCurrentOrgId: sample.currentOrgId,
    involvedOrgIds,
  });

  if (!allowed) {
    await recordAuditLog({
      actorUserId: user.userId,
      organisationId: user.organisationId,
      action: "EVIDENCE_UPLOAD",
      resourceType: "Sample",
      resourceId: sample.id,
      outcome: "BLOCKED",
      ipAddress: getClientIp(request),
      details: { reason: "Organisation lacks access to sample" },
    });
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this sample" },
      { status: 403 }
    );
  }

  const plaintext = Buffer.from(await file.arrayBuffer());
  if (plaintext.byteLength === 0) {
    return NextResponse.json(
      { error: "Uploaded file cannot be empty" },
      { status: 400 }
    );
  }
  if (plaintext.byteLength > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File exceeds maximum upload size of 10 MiB" },
      { status: 413 }
    );
  }

  const mimeType =
    typeof file.type === "string" && file.type.trim().length > 0
      ? file.type.trim()
      : "application/octet-stream";

  if (!isAllowedMime(mimeType)) {
    return NextResponse.json(
      {
        error: `Unsupported evidence type "${mimeType}". Upload an image, PDF, CSV, JSON, audio, video or plain text file.`,
      },
      { status: 415 }
    );
  }

  const originalName =
    "name" in file && typeof file.name === "string" ? file.name : "evidence.bin";
  const storageKey = buildSafeStorageKey(sample.id, originalName);

  const storage = getStorageProvider();
  const stored = await storage.putEncrypted(storageKey, plaintext, mimeType);

  let evidence;
  try {
    evidence = await prisma.evidence.create({
      data: {
        sampleId: sample.id,
        uploadedByUserId: user.userId,
        organisationId: user.organisationId,
        evidenceType: parsed.data.evidenceType,
        title: parsed.data.title,
        mimeType,
        byteSize: stored.byteSize,
        sha256: stored.plaintextSha256,
        sethuMediaHash: stored.sethuMediaHash,
        storageDriver: stored.driver,
        storageKey: stored.storageKey,
        encryptionIv: stored.ivHex,
        encryptionTag: stored.tagHex,
        isSimulated: parsed.data.isSimulated === "true",
        lifecycleStage: parsed.data.lifecycleStage ?? null,
      },
      select: {
        id: true,
        sampleId: true,
        uploadedByUserId: true,
        organisationId: true,
        evidenceType: true,
        title: true,
        mimeType: true,
        byteSize: true,
        sha256: true,
        sethuMediaHash: true,
        storageDriver: true,
        isSimulated: true,
        lifecycleStage: true,
        createdAt: true,
      },
    });
  } catch (error) {
    await storage.deleteObject(stored.storageKey).catch(() => {});
    throw error;
  }

  await recordAuditLog({
    actorUserId: user.userId,
    organisationId: user.organisationId,
    action: "EVIDENCE_UPLOAD",
    resourceType: "Evidence",
    resourceId: evidence.id,
    outcome: "SUCCESS",
    ipAddress: getClientIp(request),
    details: {
      sampleId: evidence.sampleId,
      evidenceType: evidence.evidenceType,
      byteSize: evidence.byteSize,
      sha256: evidence.sha256,
      storageDriver: evidence.storageDriver,
      isSimulated: evidence.isSimulated,
    },
  });

  return NextResponse.json({ evidence }, { status: 201 });
}
