import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiPermission("admin:audit_logs");
  if (auth.errorResponse) return auth.errorResponse;

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      actorUser: { select: { name: true, email: true, role: true } },
      organisation: { select: { code: true, name: true } },
    },
  });

  return NextResponse.json({ logs });
}
