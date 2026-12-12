import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { getDigitalTwin } from "@/lib/samples/service";
import { fetchSethuAssetLive } from "@/lib/sethu/assets";
import { verifyCredentialWithFreshNonce } from "@/lib/sethu/credentials";

const verifySchema = z.object({
  credentialId: z.string().optional(),
  credential: z.string().optional(),
  disclose: z.array(z.string()).optional(),
  audience: z.string().min(2).default("tracewell.public.verifier"),
});

// Public verification lookup. Only the opaque QR token (or a Sethu asset id) is
// accepted: a sample code is guessable, so allowing it here would let anyone
// enumerate every specimen's custody history without a credential.
export async function GET(req: NextRequest) {
  const ref = new URL(req.url).searchParams.get("ref")?.trim();
  if (!ref) {
    return NextResponse.json(
      { error: "Query parameter ?ref=<qrToken> is required" },
      { status: 400 }
    );
  }

  const isOpaqueToken = ref.startsWith("twq_");
  const isSethuAsset = ref.startsWith("tracewell-");

  if (!isOpaqueToken && !isSethuAsset) {
    // A signed-in operator may look up by sample code; the public may not.
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        {
          error:
            "A sample code is not a public reference. Scan the sample QR code, or sign in to look up by sample code.",
        },
        { status: 403 }
      );
    }
  }

  const publicTwin = await getDigitalTwin(ref, "PUBLIC");
  if (!publicTwin || publicTwin.scope !== "PUBLIC") {
    return NextResponse.json(
      { error: "Sample or proof reference not found" },
      { status: 404 }
    );
  }

  let sethuLive = null;
  if (publicTwin.trust.sethuAsset?.sethuAssetId) {
    sethuLive = await fetchSethuAssetLive(
      publicTwin.trust.sethuAsset.sethuAssetId
    );
  }

  return NextResponse.json({
    twin: publicTwin,
    sethuLive,
  });
}

// Public or authenticated credential verification via Sethu POST /v1/verify with fresh single-use nonce
export async function POST(req: NextRequest) {
  const parsed = verifySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid verification payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const user = await getSessionUser();
  const result = await verifyCredentialWithFreshNonce({
    credentialId: parsed.data.credentialId,
    rawPresentationOrJwt: parsed.data.credential,
    disclose: parsed.data.disclose,
    audience: parsed.data.audience,
    verifierUserId: user?.userId ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    report: result.report,
    sethuResponse: result.sethuResponse,
  });
}
