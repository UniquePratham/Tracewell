import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import {
  assertSampleAccess,
  loadSampleAccessContext,
  sampleScopeForUser,
} from "@/lib/rbac";
import { issueMilestoneCredential } from "@/lib/sethu/credentials";
import { credentialPhase } from "@/lib/sethu/state";

const issueSchema = z.object({
  sampleId: z.string().min(1),
  milestoneType: z.string().min(2).max(64),
  schemaId: z.string().optional(),
  validDays: z.number().int().min(1).max(3650).default(180),
});

export async function GET(req: NextRequest) {
  const auth = await requireApiPermission("sample:read");
  if (auth.errorResponse) return auth.errorResponse;

  const sampleId = new URL(req.url).searchParams.get("sampleId");
  const scope = sampleScopeForUser(auth.user);
  const credentials = await prisma.credential.findMany({
    where: {
      ...(sampleId ? { sampleId } : {}),
      ...(scope ? { sample: scope } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      sample: { select: { id: true, sampleCode: true, category: true } },
    },
  });

  // Whether the caller's own organisation can issue, for operators who cannot
  // read the Sethu admin view (/api/sethu/bootstrap needs sethu:manage).
  const SCHEMA = "tracewell-sample-lifecycle-v1";
  const [orgDid, schema, issuer] = await Promise.all([
    prisma.organisationDID.findFirst({
      where: { organisationId: auth.user.organisationId, subjectType: "Organization", isActive: true },
      select: { did: true },
    }),
    prisma.credentialSchema.findFirst({ where: { schemaId: SCHEMA }, select: { sethuStatus: true } }),
    prisma.issuerPermission.findFirst({
      where: { organisationId: auth.user.organisationId, schemaId: SCHEMA },
      select: { status: true },
    }),
  ]);
  const issuance = {
    orgDid: Boolean(orgDid),
    schemaActive: schema?.sethuStatus === "ACTIVE",
    issuerApproved: issuer?.status === "APPROVED",
  };
  return NextResponse.json({ credentials, issuance });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiPermission("sethu:issue_credential");
  if (auth.errorResponse) return auth.errorResponse;

  const parsed = issueSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid credential issue payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const sample = await loadSampleAccessContext(prisma, parsed.data.sampleId);
  if (!sample) {
    return NextResponse.json({ error: "Sample not found" }, { status: 404 });
  }
  if (!assertSampleAccess(auth.user, sample)) {
    return NextResponse.json(
      { error: "Forbidden: organisation does not have access to this sample" },
      { status: 403 }
    );
  }

  const result = await issueMilestoneCredential({
    sampleId: sample.id,
    milestoneType: parsed.data.milestoneType,
    actorUserId: auth.user.userId,
    issuerOrgId: auth.user.organisationId,
    schemaId: parsed.data.schemaId,
    validDays: parsed.data.validDays,
    syncNow: true,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, blockingReason: result.error },
      { status: result.status }
    );
  }

  // Report the phase explicitly so the UI never shows a queued row as issued.
  const credential = result.credential;
  const phase = credentialPhase(credential.status, credential.sethuCredentialId);

  return NextResponse.json(
    {
      credential,
      phase,
      message:
        phase === "CONFIRMED"
          ? `Credential issued on Sethu (${credential.sethuCredentialId}).`
          : phase === "FAILED"
            ? "Credential was queued but Sethu rejected it. Check the outbox job for the error."
            : "Credential queued locally. It is not on the Sethu ledger yet; flush the outbox to submit it.",
    },
    { status: 201 }
  );
}
