import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/auth";
import { ensureOrganisationDids } from "@/lib/sethu/identity";
import {
  ensureIssuerPermission,
  syncSchemaRegistry,
  TRACEWELL_LIFECYCLE_SCHEMA_ID,
} from "@/lib/sethu/schemas";

export async function GET() {
  const auth = await requireApiPermission("sethu:manage");
  if (auth.errorResponse) return auth.errorResponse;

  const [dids, schemas, issuers] = await Promise.all([
    prisma.organisationDID.findMany({
      include: { organisation: { select: { code: true, name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.credentialSchema.findMany({ orderBy: { schemaId: "asc" } }),
    prisma.issuerPermission.findMany({
      include: { organisation: { select: { code: true, name: true } } },
    }),
  ]);

  return NextResponse.json({ dids, schemas, issuers });
}

export async function POST() {
  const auth = await requireApiPermission("sethu:manage");
  if (auth.errorResponse) return auth.errorResponse;

  const didResults = await ensureOrganisationDids();
  const primaryIssuerDid =
    didResults.find((d) => d.orgCode === "HOSP-A")?.did ??
    didResults.find((d) => d.role === "issuer")?.did ??
    null;

  const schemaSummary = await syncSchemaRegistry(primaryIssuerDid);

  const issuerPermissions = [];
  for (const d of didResults.filter((x) => x.role === "issuer")) {
    try {
      const org = await prisma.organisation.findUnique({
        where: { code: d.orgCode },
      });
      const perm = await ensureIssuerPermission(
        d.did,
        TRACEWELL_LIFECYCLE_SCHEMA_ID,
        org?.id
      );
      issuerPermissions.push(perm);
    } catch {
      // Schema may still be pending or rate-limited; caller inspects status
    }
  }

  return NextResponse.json({
    dids: didResults,
    schemaSummary,
    issuerPermissions,
  });
}
