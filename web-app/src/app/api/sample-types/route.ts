import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SampleCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionUser, requireApiPermission } from "@/lib/auth";

const sampleTypeSchema = z.object({
  code: z.string().min(2).max(32),
  category: z.nativeEnum(SampleCategory),
  name: z.string().min(2).max(120),
  description: z.string().max(500).default(""),
  minTempC: z.number().nullable().optional(),
  maxTempC: z.number().nullable().optional(),
  maxTransitHours: z.number().int().positive().nullable().optional(),
  mandatoryEvidenceByStage: z.record(z.array(z.string())).default({}),
  allowedOrgSequence: z.array(z.string()).default([]),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const sampleTypes = await prisma.sampleType.findMany({
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ sampleTypes });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiPermission("admin:templates");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = sampleTypeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid sample type payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const sampleType = await prisma.sampleType.upsert({
    where: { code: parsed.data.code.toUpperCase() },
    create: {
      code: parsed.data.code.toUpperCase(),
      category: parsed.data.category,
      name: parsed.data.name,
      description: parsed.data.description,
      minTempC: parsed.data.minTempC ?? null,
      maxTempC: parsed.data.maxTempC ?? null,
      maxTransitHours: parsed.data.maxTransitHours ?? null,
      mandatoryEvidenceByStage: parsed.data.mandatoryEvidenceByStage,
      allowedOrgSequence: parsed.data.allowedOrgSequence,
    },
    update: {
      name: parsed.data.name,
      description: parsed.data.description,
      minTempC: parsed.data.minTempC ?? null,
      maxTempC: parsed.data.maxTempC ?? null,
      maxTransitHours: parsed.data.maxTransitHours ?? null,
      mandatoryEvidenceByStage: parsed.data.mandatoryEvidenceByStage,
      allowedOrgSequence: parsed.data.allowedOrgSequence,
    },
  });

  return NextResponse.json({ sampleType }, { status: 201 });
}
