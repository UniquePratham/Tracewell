import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { assertSampleAccess, loadSampleAccessContext } from "@/lib/rbac";
import { splitSampleIntoAliquots } from "@/lib/samples/lineage";

const splitSchema = z.object({
  aliquots: z
    .array(
      z.object({
        aliquotLabel: z.string().min(2).max(80),
        purpose: z.string().min(2).max(160),
        splitVolumeOrPortion: z.string().max(64).optional(),
        sealId: z.string().max(64).optional(),
      })
    )
    .min(1)
    .max(12),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("sample:split_aliquot");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = splitSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid aliquot split payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id } = await context.params;

  const parent = await loadSampleAccessContext(prisma, id);
  if (!parent) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }
  if (!assertSampleAccess(auth.user, parent)) {
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this sample" },
      { status: 403 }
    );
  }

  const result = await splitSampleIntoAliquots({
    parentSampleId: parent.id,
    actorUserId: auth.user.userId,
    actorOrgId: auth.user.organisationId,
    aliquots: parsed.data.aliquots,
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

  return NextResponse.json({ children: result.children }, { status: 201 });
}
