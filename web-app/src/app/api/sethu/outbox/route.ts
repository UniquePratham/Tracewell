import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { dispatchOutboxBatch } from "@/lib/sethu/outbox";

export async function GET() {
  const auth = await requireApiPermission("sethu:manage");
  if (auth.errorResponse) return auth.errorResponse;

  const jobs = await prisma.outboxJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const counts = jobs.reduce<Record<string, number>>((acc, j) => {
    acc[j.status] = (acc[j.status] ?? 0) + 1;
    return acc;
  }, {});

  return NextResponse.json({ jobs, counts });
}

export async function POST() {
  const auth = await requireApiPermission("sethu:manage");
  if (auth.errorResponse) return auth.errorResponse;

  const summary = await dispatchOutboxBatch({ limit: 10 });
  return NextResponse.json({ summary });
}
