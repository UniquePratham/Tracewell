import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { assertSampleAccess, loadSampleAccessContext } from "@/lib/rbac";
import { getSampleLineageGraph } from "@/lib/samples/lineage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("sample:read");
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

  const graph = await getSampleLineageGraph(sample.id);
  if (!graph) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }
  return NextResponse.json(graph);
}
