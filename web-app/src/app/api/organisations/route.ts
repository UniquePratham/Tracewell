import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { OrganisationType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSessionUser, requireApiPermission } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const orgSchema = z.object({
  code: z.string().min(2).max(32),
  name: z.string().min(2).max(120),
  orgType: z.nativeEnum(OrganisationType),
  isActive: z.boolean().default(true),
  isAuthorised: z.boolean().default(true),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const organisations = await prisma.organisation.findMany({
    orderBy: { code: "asc" },
    include: {
      dids: { select: { id: true, did: true, subjectType: true, roleLabel: true, isActive: true, isSandboxSimulated: true } },
      _count: { select: { users: true, custodySamples: true } },
    },
  });

  return NextResponse.json({ organisations });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiPermission("admin:organisations");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = orgSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid organisation payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const org = await prisma.organisation.upsert({
    where: { code: parsed.data.code.toUpperCase() },
    create: {
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      orgType: parsed.data.orgType,
      isActive: parsed.data.isActive,
      isAuthorised: parsed.data.isAuthorised,
    },
    update: {
      name: parsed.data.name,
      orgType: parsed.data.orgType,
      isActive: parsed.data.isActive,
      isAuthorised: parsed.data.isAuthorised,
    },
  });

  await recordAuditLog({
    actorUserId: auth.user.userId,
    organisationId: auth.user.organisationId,
    action: "ORGANISATION_UPSERTED",
    resourceType: "Organisation",
    resourceId: org.id,
    outcome: "SUCCESS",
    details: { code: org.code, isAuthorised: org.isAuthorised },
  });

  return NextResponse.json({ organisation: org }, { status: 201 });
}
