import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma, TransferStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import {
  assertSampleAccess,
  loadSampleAccessContext,
  transferScopeForUser,
} from "@/lib/rbac";
import { initiateCustodyTransfer } from "@/lib/custody/handover";
import { checkIdempotency, saveIdempotency } from "@/lib/errors/engine";

const initiateSchema = z.object({
  sampleId: z.string().min(1),
  toOrgId: z.string().min(1),
  expiresInHours: z.number().int().min(1).max(168).default(24),
  notes: z.string().max(500).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const status = new URL(req.url).searchParams.get("status") as TransferStatus | null;
  const where: Prisma.CustodyTransferWhereInput = {};
  if (status) where.status = status;

  const scope = transferScopeForUser(auth.user);
  if (scope) Object.assign(where, scope);

  const transfers = await prisma.custodyTransfer.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      sample: {
        select: {
          id: true,
          sampleCode: true,
          category: true,
          currentStage: true,
          sealId: true,
          sealIntact: true,
        },
      },
      fromOrg: { select: { id: true, code: true, name: true } },
      toOrg: { select: { id: true, code: true, name: true } },
      acknowledgements: {
        orderBy: { acknowledgedAt: "asc" },
        include: {
          actor: { select: { id: true, name: true, role: true } },
          actorOrg: { select: { code: true, name: true } },
        },
      },
    },
  });

  return NextResponse.json({ transfers });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiPermission("transfer:initiate");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = initiateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid transfer payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const idemKey = req.headers.get("x-idempotency-key");
  const idem = await checkIdempotency({
    key: idemKey,
    scope: "transfer:initiate",
    requestPayload: parsed.data,
  });
  if (idem.hit) {
    if (idem.conflict) {
      return NextResponse.json(
        { error: "Idempotency key reused with conflicting payload" },
        { status: 409 }
      );
    }
    return NextResponse.json(idem.body, { status: idem.status });
  }

  const sample = await loadSampleAccessContext(prisma, parsed.data.sampleId);
  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }
  if (!assertSampleAccess(auth.user, sample)) {
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this sample" },
      { status: 403 }
    );
  }
  // Only the organisation holding the sample can hand it over.
  if (
    auth.user.role !== "PLATFORM_ADMIN" &&
    (sample.currentOrgId ?? sample.collectionOrgId) !== auth.user.organisationId
  ) {
    return NextResponse.json(
      { error: "Forbidden: only the organisation holding this sample can send it" },
      { status: 403 }
    );
  }

  const result = await initiateCustodyTransfer({
    sampleId: sample.id,
    initiatedByUserId: auth.user.userId,
    fromOrgId: auth.user.organisationId,
    toOrgId: parsed.data.toOrgId,
    expiresInHours: parsed.data.expiresInHours,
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

  const responseBody = {
    transfer: result.transfer,
    qrPayload: result.qrPayload,
    qrDataUrl: result.qrDataUrl,
  };
  await saveIdempotency({
    key: idemKey,
    scope: "transfer:initiate",
    requestPayload: parsed.data,
    responseStatus: 201,
    responseBody,
  });

  return NextResponse.json(responseBody, { status: 201 });
}
