import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isApprover } from "@/lib/identity";

export const dynamic = "force-dynamic";

/** Pending service ID sign-ups the caller may decide on, plus recent decisions. */
export async function GET(): Promise<NextResponse> {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const me = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true, canApproveMembers: true, organisationId: true },
  });
  if (!me || !isApprover(me)) {
    return NextResponse.json({ error: "Forbidden: only your organisation's approver can review sign-ups" }, { status: 403 });
  }
  const scope = me.role === "PLATFORM_ADMIN" ? {} : { organisationId: me.organisationId };
  const select = {
    id: true,
    name: true,
    email: true,
    role: true,
    serviceId: true,
    identityStatus: true,
    identityNote: true,
    identityVerifiedAt: true,
    createdAt: true,
    organisation: { select: { code: true, name: true } },
  } as const;
  const [pending, decided] = await Promise.all([
    prisma.user.findMany({ where: { ...scope, identityStatus: "PENDING" }, select, orderBy: { createdAt: "asc" } }),
    prisma.user.findMany({
      where: { ...scope, identityStatus: { in: ["VERIFIED", "REJECTED"] } },
      select,
      orderBy: { identityVerifiedAt: "desc" },
      take: 10,
    }),
  ]);
  return NextResponse.json(
    { scope: me.role === "PLATFORM_ADMIN" ? "all" : session.organisationName, pending, decided },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
