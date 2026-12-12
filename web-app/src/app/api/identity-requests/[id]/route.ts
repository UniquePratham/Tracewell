import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";
import { canApproveFor } from "@/lib/identity";

const schema = z.object({
  action: z.enum(["approve", "reject"]),
  note: z.string().trim().max(240).optional(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const { id } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid status action payload" }, { status: 400 });
  if (parsed.data.action === "reject" && !parsed.data.note) {
    return NextResponse.json({ error: "Give a short reason so the person knows what to fix." }, { status: 422 });
  }

  const [me, target] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.userId }, select: { id: true, role: true, organisationId: true, canApproveMembers: true } }),
    prisma.user.findUnique({ where: { id }, select: { id: true, organisationId: true, identityStatus: true, email: true } }),
  ]);
  if (!me || !target) return NextResponse.json({ error: "That sign-up request no longer exists." }, { status: 404 });
  if (!canApproveFor({ ...me, userId: me.id }, target)) {
    await recordAuditLog({
      actorUserId: me.id,
      organisationId: me.organisationId,
      action: "IDENTITY_DECISION",
      resourceType: "User",
      resourceId: target.id,
      outcome: "BLOCKED",
      details: { reason: "NOT_APPROVER_FOR_ORGANISATION" },
    });
    return NextResponse.json({ error: "Forbidden: only an approver in this person's organisation can decide" }, { status: 403 });
  }
  if (target.identityStatus !== "PENDING") {
    return NextResponse.json({ error: "This request has already been decided. Refresh to see the latest." }, { status: 409 });
  }

  const approve = parsed.data.action === "approve";
  await prisma.user.update({
    where: { id: target.id },
    data: {
      identityStatus: approve ? "VERIFIED" : "REJECTED",
      isActive: approve,
      identityVerifiedAt: new Date(),
      identityVerifiedById: me.id,
      identityVerifiedOrgId: me.organisationId,
      identityNote: approve ? null : parsed.data.note ?? null,
    },
  });
  await recordAuditLog({
    actorUserId: me.id,
    organisationId: target.organisationId,
    action: approve ? "IDENTITY_APPROVED" : "IDENTITY_REJECTED",
    resourceType: "User",
    resourceId: target.id,
    outcome: "SUCCESS",
    details: { email: target.email, approverOrganisationId: me.organisationId },
  });
  return NextResponse.json({ ok: true, status: approve ? "VERIFIED" : "REJECTED" });
}
