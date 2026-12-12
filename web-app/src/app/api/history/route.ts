import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { historyScopeForUser } from "@/lib/rbac";

/**
 * Read-only history of the work the signed-in user's organisation did: the
 * handovers it sent, carried or received, and the custody steps its people
 * recorded. It is separate from the task list and never carries actions. Other
 * organisations' records are not included (admin and verifier see all).
 */
export async function GET() {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const scope = historyScopeForUser(auth.user);

  const [handovers, steps] = await Promise.all([
    prisma.custodyTransfer.findMany({
      where: scope.transfers,
      orderBy: { createdAt: "desc" },
      take: 60,
      select: {
        id: true,
        transferRef: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        sample: { select: { sampleCode: true, currentStage: true } },
        fromOrg: { select: { code: true, name: true } },
        toOrg: { select: { code: true, name: true } },
        acknowledgements: {
          orderBy: { acknowledgedAt: "asc" },
          select: {
            partyRole: true,
            decision: true,
            acknowledgedAt: true,
            actorOrgId: true,
            actor: { select: { name: true } },
            actorOrg: { select: { code: true } },
          },
        },
      },
    }),
    prisma.sampleEvent.findMany({
      where: scope.events,
      orderBy: { timestamp: "desc" },
      take: 80,
      select: {
        id: true,
        eventType: true,
        lifecycleStage: true,
        timestamp: true,
        sample: { select: { sampleCode: true } },
        actorUser: { select: { name: true, role: true } },
      },
    }),
  ]);

  return NextResponse.json({
    scope: scope.all ? "all" : "organisation",
    organisationId: auth.user.organisationId,
    handovers,
    steps,
  });
}
