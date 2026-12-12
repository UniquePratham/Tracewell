import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { canAccessSampleForOrg, involvedOrgIdsOf } from "@/lib/rbac";
import { verifyEventHashChain } from "@/lib/custody/events";
import { sampleRefWhere } from "@/lib/sample-code";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const sample = await prisma.sample.findFirst({
    where: sampleRefWhere(id),
    include: {
      transfers: { select: { fromOrgId: true, toOrgId: true, acknowledgements: { select: { actorOrgId: true } } } },
    },
  });

  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }

  const involvedOrgIds = involvedOrgIdsOf(sample.transfers);
  const allowed = canAccessSampleForOrg({
    role: auth.user.role,
    userOrgId: auth.user.organisationId,
    sampleCollectionOrgId: sample.collectionOrgId,
    sampleCurrentOrgId: sample.currentOrgId,
    involvedOrgIds,
  });
  if (!allowed) {
    return NextResponse.json(
      { error: "Forbidden for this organisation" },
      { status: 403 }
    );
  }

  const events = await prisma.sampleEvent.findMany({
    where: { sampleId: sample.id },
    orderBy: { sequenceNumber: "asc" },
    include: {
      actorUser: { select: { id: true, name: true, role: true } },
      previousCustodian: { select: { id: true, name: true } },
      newCustodian: { select: { id: true, name: true } },
      fromOrg: { select: { id: true, code: true, name: true } },
      toOrg: { select: { id: true, code: true, name: true } },
    },
  });

  const chainVerification = verifyEventHashChain(events);

  return NextResponse.json({
    sampleId: sample.id,
    sampleCode: sample.sampleCode,
    events,
    chainVerification,
  });
}
