import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { LifecycleStage, Prisma, SampleCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { registerSample } from "@/lib/samples/service";
import { checkIdempotency, saveIdempotency } from "@/lib/errors/engine";

const registerSchema = z.object({
  sampleCode: z.string().max(48).optional(),
  sampleTypeCode: z.string().min(1),
  collectionLocation: z.string().max(160).optional(),
  sealId: z.string().max(64).optional(),
  externalReference: z.string().max(120).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") as SampleCategory | null;
  const stage = searchParams.get("stage") as LifecycleStage | null;
  const q = searchParams.get("q")?.trim();

  const where: Prisma.SampleWhereInput = {};
  if (category) where.category = category;
  if (stage) where.currentStage = stage;
  if (q) {
    where.OR = [
      { sampleCode: { contains: q, mode: "insensitive" } },
      { sealId: { contains: q, mode: "insensitive" } },
    ];
  }

  if (
    auth.user.role !== "PLATFORM_ADMIN" &&
    auth.user.role !== "INDEPENDENT_VERIFIER"
  ) {
    where.AND = [
      {
        OR: [
          { collectionOrgId: auth.user.organisationId },
          { currentOrgId: auth.user.organisationId },
          {
            transfers: {
              some: {
                OR: [
                  { fromOrgId: auth.user.organisationId },
                  { toOrgId: auth.user.organisationId },
                ],
              },
            },
          },
        ],
      },
    ];
  }

  const samples = await prisma.sample.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      sampleType: { select: { code: true, name: true, category: true } },
      collectionOrg: { select: { id: true, code: true, name: true } },
      currentOrg: { select: { id: true, code: true, name: true } },
      currentCustodian: { select: { id: true, name: true, role: true } },
      sethuAsset: { select: { sethuAssetId: true, syncStatus: true } },
      _count: {
        select: {
          incidents: true,
          evidence: true,
          credentials: true,
        },
      },
    },
  });

  return NextResponse.json({ samples });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiPermission("sample:register");
  if (auth.errorResponse) return auth.errorResponse;

  const body = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sample payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const idemKey = req.headers.get("x-idempotency-key");
  const idem = await checkIdempotency({
    key: idemKey,
    scope: "sample:register",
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

  const result = await registerSample({
    sampleCode: parsed.data.sampleCode,
    sampleTypeCode: parsed.data.sampleTypeCode,
    collectionOrgId: auth.user.organisationId,
    collectorUserId: auth.user.userId,
    collectionLocation: parsed.data.collectionLocation,
    sealId: parsed.data.sealId,
    externalReference: parsed.data.externalReference,
    metadata: parsed.data.metadata,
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
    sample: result.sample,
    qrDataUrl: result.qrDataUrl,
  };
  await saveIdempotency({
    key: idemKey,
    scope: "sample:register",
    requestPayload: parsed.data,
    responseStatus: 201,
    responseBody,
  });

  return NextResponse.json(responseBody, { status: 201 });
}
