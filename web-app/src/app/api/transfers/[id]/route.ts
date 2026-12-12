import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { buildTransferQrPayload, generateQrDataUrl } from "@/lib/samples/qr";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const transfer = await prisma.custodyTransfer.findFirst({
    where: {
      OR: [{ id }, { transferRef: id }, { transferQrToken: id }],
    },
    include: {
      sample: {
        select: {
          id: true,
          sampleCode: true,
          category: true,
          currentStage: true,
          sealId: true,
          sealIntact: true,
        },
      },
      fromOrg: { select: { id: true, code: true, name: true } },
      toOrg: { select: { id: true, code: true, name: true } },
      acknowledgements: {
        orderBy: { acknowledgedAt: "asc" },
        include: {
          actor: { select: { id: true, name: true, role: true } },
          actorOrg: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });

  if (!transfer) {
    return NextResponse.json({ error: "Transfer not found" }, { status: 404 });
  }

  // A transfer is visible to its two parties, to transport that has already
  // acted on it, and to platform-wide roles. Anyone else gets 404 so the
  // endpoint cannot be used to enumerate transfers.
  const isParty =
    auth.user.role === "PLATFORM_ADMIN" ||
    auth.user.role === "INDEPENDENT_VERIFIER" ||
    transfer.fromOrgId === auth.user.organisationId ||
    transfer.toOrgId === auth.user.organisationId ||
    transfer.acknowledgements.some(
      (a) => a.actorOrg.id === auth.user.organisationId
    );

  if (!isParty) {
    return NextResponse.json({ error: "Transfer not found" }, { status: 404 });
  }

  const qrPayload = buildTransferQrPayload(transfer.transferQrToken);
  const qrDataUrl = await generateQrDataUrl(qrPayload);

  return NextResponse.json({ transfer, qrPayload, qrDataUrl });
}
