import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { isApprover, maskServiceId, type IdentityView } from "@/lib/identity";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const u = await prisma.user.findUnique({
    where: { id: session.userId },
    include: { organisation: { select: { name: true, code: true, orgType: true } } },
  });
  if (!u) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  let verifiedByName: string | null = null;
  let verifiedOrgName: string | null = null;
  if (u.identityVerifiedById) {
    const by = await prisma.user.findUnique({ where: { id: u.identityVerifiedById }, select: { name: true } });
    verifiedByName = by?.name ?? null;
  }
  if (u.identityVerifiedOrgId) {
    const org = await prisma.organisation.findUnique({ where: { id: u.identityVerifiedOrgId }, select: { name: true } });
    verifiedOrgName = org?.name ?? null;
  }
  const identity: IdentityView = {
    status: u.identityStatus ?? "LEGACY",
    serviceIdMasked: maskServiceId(u.serviceId),
    verifiedAt: u.identityVerifiedAt?.toISOString() ?? null,
    verifiedByName,
    verifiedOrgName,
    note: u.identityNote,
  };
  return NextResponse.json(
    {
      profile: {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        organisation: u.organisation,
        createdAt: u.createdAt.toISOString(),
        avatar: u.avatarData ?? null,
        canApprove: isApprover(u),
      },
      identity,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z
    .string()
    .trim()
    .max(24)
    .regex(/^[+0-9 ()-]*$/, "Use digits, spaces and + ( ) - only")
    .optional(),
});

export async function PATCH(request: Request): Promise<NextResponse> {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile payload", issues: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const data: { name?: string; phone?: string | null } = {};
  if (parsed.data.name !== undefined) data.name = parsed.data.name;
  if (parsed.data.phone !== undefined) data.phone = parsed.data.phone || null;
  await prisma.user.update({ where: { id: session.userId }, data });
  await recordAuditLog({
    actorUserId: session.userId,
    organisationId: session.organisationId,
    action: "PROFILE_UPDATE",
    resourceType: "User",
    resourceId: session.userId,
    outcome: "SUCCESS",
    details: { fields: Object.keys(data) },
  });
  return NextResponse.json({ ok: true });
}
