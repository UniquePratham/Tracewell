import { NextRequest, NextResponse } from "next/server";
import type {
  ErrorRuleType,
  IncidentSeverity,
  Prisma,
  ResolutionStatus,
} from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { incidentScopeForUser } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const auth = await requireApiPermission("incident:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as ResolutionStatus | null;
  const errorType = searchParams.get("errorType") as ErrorRuleType | null;
  const severity = searchParams.get("severity") as IncidentSeverity | null;
  const sampleId = searchParams.get("sampleId");

  const where: Prisma.ErrorIncidentWhereInput = {};
  if (status) where.resolutionStatus = status;
  if (errorType) where.errorType = errorType;
  if (severity) where.severity = severity;
  if (sampleId) where.sampleId = sampleId;

  const scope = incidentScopeForUser(auth.user);
  if (scope) Object.assign(where, scope);

  const incidents = await prisma.errorIncident.findMany({
    where,
    orderBy: { detectedAt: "desc" },
    include: {
      sample: { select: { id: true, sampleCode: true, currentStage: true } },
      organisation: { select: { id: true, code: true, name: true } },
      resolvedBy: { select: { id: true, name: true, role: true } },
    },
  });

  return NextResponse.json({ incidents });
}
