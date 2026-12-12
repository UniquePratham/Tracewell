import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission, getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { acknowledgeCustodyTransfer } from "@/lib/custody/handover";
import { prisma } from "@/lib/db";

const ackSchema = z.object({
  decision: z.enum(["CARRIER_PICKUP", "ACCEPTED", "REJECTED", "DISPUTED"]),
  scannedSampleCode: z.string().min(1),
  scannedSealId: z.string().optional(),
  sealIntact: z.boolean().default(true),
  remarks: z.string().max(500).optional(),
  location: z.string().max(160).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const parsed = ackSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid acknowledgement payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const isPickup = parsed.data.decision === "CARRIER_PICKUP";
  const neededPermission = isPickup ? "transfer:pickup" : "transfer:receive";
  if (!hasPermission(user.role, neededPermission)) {
    const authFail = await requireApiPermission(neededPermission);
    if (authFail.errorResponse) return authFail.errorResponse;
  }

  const { id } = await context.params;

  // One role per stage: the courier's pickup (IN_TRANSIT) comes before the
  // lab's receipt, so reception cannot skip the courier's step.
  if (!isPickup && user.role !== "PLATFORM_ADMIN") {
    const pickedUp = await prisma.transferAcknowledgement.count({
      where: { transferId: id, decision: "CARRIER_PICKUP" },
    });
    if (pickedUp === 0) {
      return NextResponse.json(
        { error: "This handover is waiting for the courier to pick it up. Receive it once it is in transit." },
        { status: 409 }
      );
    }
  }

  const result = await acknowledgeCustodyTransfer({
    transferId: id,
    actorUserId: user.userId,
    actorOrgId: user.organisationId,
    partyRole: isPickup ? "TRANSPORT" : "RECEIVER",
    decision: parsed.data.decision,
    scannedSampleCode: parsed.data.scannedSampleCode,
    scannedSealId: parsed.data.scannedSealId,
    sealIntact: parsed.data.sealIntact,
    remarks: parsed.data.remarks,
    location: parsed.data.location,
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

  return NextResponse.json({ transfer: result.transfer });
}
