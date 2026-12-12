import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, hashPassword, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAuditLog } from "@/lib/audit";

const schema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  // Shared demo accounts keep their published password so everyone can still try the app.
  if (session.email.endsWith(".demo")) {
    return NextResponse.json(
      { error: "Demo accounts keep their shared password so everyone can try TraceWell. Request your own account to set one." },
      { status: 403 }
    );
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "The new password must be at least 8 characters." }, { status: 400 });
  }
  const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { passwordHash: true } });
  if (!user || !(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    await recordAuditLog({
      actorUserId: session.userId,
      organisationId: session.organisationId,
      action: "PROFILE_PASSWORD_CHANGE",
      resourceType: "User",
      resourceId: session.userId,
      outcome: "FAILURE",
      details: { reason: "CURRENT_PASSWORD_MISMATCH" },
    });
    return NextResponse.json({ error: "Your current password is not correct." }, { status: 403 });
  }
  await prisma.user.update({
    where: { id: session.userId },
    data: { passwordHash: await hashPassword(parsed.data.newPassword) },
  });
  await recordAuditLog({
    actorUserId: session.userId,
    organisationId: session.organisationId,
    action: "PROFILE_PASSWORD_CHANGE",
    resourceType: "User",
    resourceId: session.userId,
    outcome: "SUCCESS",
  });
  return NextResponse.json({ ok: true });
}
