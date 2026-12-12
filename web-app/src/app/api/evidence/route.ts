import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { sampleScopeForUser } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const auth = await requireApiPermission("evidence:read");
  if (auth.errorResponse) return auth.errorResponse;

  const sampleId = new URL(req.url).searchParams.get("sampleId");
  const scope = sampleScopeForUser(auth.user);

  const where: Prisma.EvidenceWhereInput = {};
  if (sampleId) where.sampleId = sampleId;
  if (scope) where.sample = scope;

  const [evidence, sensorReadings] = await Promise.all([
    prisma.evidence.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 80,
      select: {
        id: true,
        sampleId: true,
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
        sample: { select: { sampleCode: true, category: true } },
        organisation: { select: { code: true, name: true } },
        uploadedBy: { select: { name: true, role: true } },
      },
    }),
    prisma.sensorReading.findMany({
      where: scope ? { sample: scope } : undefined,
      orderBy: { recordedAt: "desc" },
      take: 50,
      include: {
        sample: { select: { sampleCode: true } },
      },
    }),
  ]);

  return NextResponse.json({ evidence, sensorReadings });
}
