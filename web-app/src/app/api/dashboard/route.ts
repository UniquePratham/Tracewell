import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import {
  incidentScopeForUser,
  sampleScopeForUser,
  transferScopeForUser,
} from "@/lib/rbac";
import { getSethuClient } from "@/lib/sethu/client";

export async function GET() {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const scope = sampleScopeForUser(auth.user);
  const sampleWhere = scope ?? {};

  // Fourteen whole days ending today (UTC), oldest first.
  const DAYS = 14;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const since = new Date(today.getTime() - (DAYS - 1) * 86_400_000);
  const dayKeys = Array.from({ length: DAYS }, (_, i) =>
    new Date(since.getTime() + i * 86_400_000).toISOString().slice(0, 10)
  );
  // Same scopes as the Incident Centre and Transfers lists, so the numbers match.
  // Transfers are task-scoped: only handovers this person can act on now.
  const rawTransferScope = transferScopeForUser(auth.user);
  const transferView = rawTransferScope === null ? "all" : "tasks";
  const transferScope = rawTransferScope ?? {};
  const incidentScope = incidentScopeForUser(auth.user) ?? {};

  const [
    totalSamples,
    pendingTransfers,
    openIncidents,
    verifiedCredentials,
    outboxPending,
    stageBreakdown,
    recentIncidents,
    recentSamples,
    eventsSince,
    samplesSince,
    incidentsByRule,
    incidentsBySeverity,
    transfersByStatus,
  ] = await Promise.all([
    prisma.sample.count({ where: sampleWhere }),
    prisma.custodyTransfer.count({
      where: {
        status: "PENDING",
        ...transferScope,
      },
    }),
    prisma.errorIncident.count({
      where: {
        resolutionStatus: "OPEN",
        ...incidentScope,
      },
    }),
    prisma.credential.count({
      where: { status: "ACTIVE", ...(scope ? { sample: scope } : {}) },
    }),
    prisma.outboxJob.count({ where: { status: { in: ["PENDING", "FAILED"] } } }),
    prisma.sample.groupBy({
      by: ["currentStage"],
      where: sampleWhere,
      _count: { _all: true },
    }),
    prisma.errorIncident.findMany({
      where: incidentScope,
      orderBy: { detectedAt: "desc" },
      take: 5,
      include: { sample: { select: { sampleCode: true } } },
    }),
    prisma.sample.findMany({
      where: sampleWhere,
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: {
        currentOrg: { select: { code: true, name: true } },
        sampleType: { select: { name: true } },
      },
    }),
    prisma.sampleEvent.findMany({
      where: { timestamp: { gte: since }, ...(scope ? { sample: scope } : {}) },
      select: { timestamp: true },
    }),
    prisma.sample.findMany({
      where: { createdAt: { gte: since }, ...sampleWhere },
      select: { createdAt: true },
    }),
    prisma.errorIncident.groupBy({
      by: ["errorType"],
      where: incidentScope,
      _count: { _all: true },
    }),
    prisma.errorIncident.groupBy({
      by: ["severity"],
      where: incidentScope,
      _count: { _all: true },
    }),
    prisma.custodyTransfer.groupBy({
      by: ["status"],
      where: transferScope,
      _count: { _all: true },
    }),
  ]);

  const bucket = (dates: Date[]) => {
    const counts = new Map(dayKeys.map((k) => [k, 0]));
    for (const d of dates) {
      const k = d.toISOString().slice(0, 10);
      if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return dayKeys.map((k) => counts.get(k) ?? 0);
  };

  return NextResponse.json({
    metrics: {
      totalSamples,
      pendingTransfers,
      openIncidents,
      verifiedCredentials,
      outboxPending,
      transferView,
    },
    stageBreakdown: stageBreakdown.map((s) => ({
      stage: s.currentStage,
      count: s._count._all,
    })),
    activity: {
      days: dayKeys,
      events: bucket(eventsSince.map((e) => e.timestamp)),
      registrations: bucket(samplesSince.map((x) => x.createdAt)),
    },
    incidentsByRule: incidentsByRule.map((r) => ({
      key: r.errorType,
      count: r._count._all,
    })),
    incidentsBySeverity: incidentsBySeverity.map((r) => ({
      key: r.severity,
      count: r._count._all,
    })),
    transfersByStatus: transfersByStatus.map((r) => ({
      key: r.status,
      count: r._count._all,
    })),
    recentIncidents,
    recentSamples,
    sethuHealth: getSethuClient().getHealthSnapshot(),
  });
}
