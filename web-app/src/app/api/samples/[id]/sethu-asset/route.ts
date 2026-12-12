import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { assertSampleAccess, loadSampleAccessContext } from "@/lib/rbac";
import {
  fetchSethuAssetLive,
  registerSampleAsSethuAsset,
} from "@/lib/sethu/assets";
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
    include: { sethuAsset: true },
  });
  if (!sample || !sample.sethuAsset) {
    return NextResponse.json(
      { error: "Sethu asset not found for sample" },
      { status: 404 }
    );
  }

  const access = await loadSampleAccessContext(prisma, sample.id);
  if (!access || !assertSampleAccess(auth.user, access)) {
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this sample" },
      { status: 403 }
    );
  }

  const live = await fetchSethuAssetLive(sample.sethuAsset.sethuAssetId);
  return NextResponse.json({ localAsset: sample.sethuAsset, live });
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("sethu:manage");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;

  const sample = await loadSampleAccessContext(prisma, id);
  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }
  if (!assertSampleAccess(auth.user, sample)) {
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this sample" },
      { status: 403 }
    );
  }

  const result = await registerSampleAsSethuAsset({
    sampleId: sample.id,
    actorUserId: auth.user.userId,
    actorOrgId: auth.user.organisationId,
    syncNow: true,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    {
      asset: result.asset,
      alreadyRegistered: result.alreadyRegistered,
    },
    { status: result.alreadyRegistered ? 200 : 201 }
  );
}
