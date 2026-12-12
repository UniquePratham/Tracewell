import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { extractOpaqueTokenFromScan } from "@/lib/samples/qr";
import { decodeSampleParam, normaliseSampleCode } from "@/lib/sample-code";

export async function GET(req: NextRequest) {
  const raw = new URL(req.url).searchParams.get("code") ?? "";
  if (!raw.trim()) {
    return NextResponse.json({ error: "code query parameter required" }, { status: 400 });
  }

  const extracted = extractOpaqueTokenFromScan(raw);
  const user = await getSessionUser();

  // Sample codes (TW-001) and transfer refs are sequential and guessable. A
  // signed-out caller may only resolve the opaque tokens printed on QR codes,
  // otherwise this endpoint would hand out the qrToken that /api/verify
  // deliberately refuses to look up by sample code.
  const isOpaqueToken =
    extracted.token.startsWith("twq_") || extracted.token.startsWith("twt_");
  if (!user && !isOpaqueToken) {
    return NextResponse.json(
      {
        error:
          "A sample code or transfer reference is not a public reference. Scan the QR code, or sign in to look up by code.",
      },
      { status: 403 }
    );
  }

  if (extracted.kind === "TRANSFER") {
    const transfer = await prisma.custodyTransfer.findFirst({
      where: user
        ? {
            OR: [
              { transferQrToken: extracted.token },
              { transferRef: extracted.token.toUpperCase() },
            ],
          }
        : { transferQrToken: extracted.token },
      include: {
        fromOrg: { select: { code: true, name: true } },
        toOrg: { select: { code: true, name: true } },
        sample: {
          select: {
            id: true,
            sampleCode: true,
            category: true,
            currentStage: true,
            sealIntact: true,
          },
        },
      },
    });
    if (!transfer) {
      return NextResponse.json({ error: "Transfer QR not found" }, { status: 404 });
    }
    return NextResponse.json({
      kind: "TRANSFER",
      transfer: {
        id: transfer.id,
        transferRef: transfer.transferRef,
        status: transfer.status,
        expiresAt: transfer.expiresAt,
        fromOrg: transfer.fromOrg,
        toOrg: transfer.toOrg,
        expectedSampleCode: user ? transfer.expectedSampleCode : undefined,
        sample: transfer.sample,
      },
    });
  }

  const sample = await prisma.sample.findFirst({
    where: user
      ? {
          OR: [
            { qrToken: extracted.token },
            { sampleCode: { equals: normaliseSampleCode(decodeSampleParam(extracted.token)), mode: "insensitive" } },
          ],
        }
      : { qrToken: extracted.token },
    select: {
      id: true,
      sampleCode: true,
      qrToken: true,
      category: true,
      currentStage: true,
      verificationStatus: true,
      sealIntact: true,
      currentOrg: { select: { code: true, name: true } },
    },
  });

  if (!sample) {
    return NextResponse.json({ error: "Sample QR not found" }, { status: 404 });
  }

  return NextResponse.json({
    kind: "SAMPLE",
    sample: {
      id: user ? sample.id : undefined,
      sampleCode: sample.sampleCode,
      qrToken: sample.qrToken,
      category: sample.category,
      currentStage: sample.currentStage,
      verificationStatus: sample.verificationStatus,
      sealIntact: sample.sealIntact,
      currentOrg: sample.currentOrg,
    },
  });
}
