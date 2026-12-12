import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import {
  assertSampleAccess,
  loadSampleAccessContext,
  sampleScopeForUser,
} from "@/lib/rbac";
import { advanceSampleStage } from "@/lib/samples/service";

const testRecordSchema = z.object({
  sampleId: z.string().min(1),
  testName: z.string().min(2).max(160),
  methodCode: z.string().max(64).optional(),
  resultSummary: z.string().min(2).max(1000),
  resultData: z.record(z.unknown()).default({}),
  calibrationEvidenceId: z.string().optional(),
  reportEvidenceId: z.string().optional(),
  advanceToTested: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const sampleId = new URL(req.url).searchParams.get("sampleId");
  const scope = sampleScopeForUser(auth.user);
  const records = await prisma.testRecord.findMany({
    where: {
      ...(sampleId ? { sampleId } : {}),
      ...(scope ? { sample: scope } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      sample: { select: { id: true, sampleCode: true, category: true, currentStage: true } },
      organisation: { select: { code: true, name: true } },
      performedBy: { select: { name: true, role: true } },
    },
  });
  return NextResponse.json({ records });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiPermission("sample:process_and_test");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = testRecordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid test record payload", details: parsed.error.flatten() },
      { status: 400 }
    );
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
  // Tests are recorded by the lab that holds the sample, nobody else.
  if (
    auth.user.role !== "PLATFORM_ADMIN" &&
    (sample.currentOrgId ?? sample.collectionOrgId) !== auth.user.organisationId
  ) {
    return NextResponse.json(
      { error: "Forbidden: tests are recorded by the lab that holds this sample" },
      { status: 403 }
    );
  }

  if (parsed.data.advanceToTested && sample.currentStage === "PROCESSING") {
    const transition = await advanceSampleStage({
      sampleId: sample.id,
      targetStage: "TESTED",
      actorUserId: auth.user.userId,
      actorOrgId: auth.user.organisationId,
      notes: `Test recorded: ${parsed.data.testName}`,
    });
    if (!transition.ok) {
      return NextResponse.json(
        {
          error: transition.error,
          rule: "rule" in transition ? transition.rule : undefined,
          incident: "incident" in transition ? transition.incident : undefined,
        },
        { status: transition.status }
      );
    }
  }

  const record = await prisma.testRecord.create({
    data: {
      sampleId: sample.id,
      performedByUserId: auth.user.userId,
      organisationId: auth.user.organisationId,
      testName: parsed.data.testName,
      methodCode: parsed.data.methodCode ?? null,
      resultSummary: parsed.data.resultSummary,
      resultDataJson: parsed.data.resultData as Prisma.InputJsonValue,
      calibrationEvidenceId: parsed.data.calibrationEvidenceId ?? null,
      reportEvidenceId: parsed.data.reportEvidenceId ?? null,
      status: "COMPLETED",
      completedAt: new Date(),
    },
  });

  return NextResponse.json({ record }, { status: 201 });
}
