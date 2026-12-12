import { prisma } from "@/lib/db";
import { getSethuClient, SethuApiError, type SethuClient } from "./client";

export const TRACEWELL_LIFECYCLE_SCHEMA_ID = "tracewell-sample-lifecycle-v1";

export const TRACEWELL_LIFECYCLE_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  type: "object",
  properties: {
    sample_code: { type: "string" },
    sample_category: { type: "string" },
    milestone_type: { type: "string" },
    lifecycle_stage: { type: "string" },
    organisation_code: { type: "string" },
    evidence_hash: { type: "string" },
    recorded_at: { type: "string" },
    is_simulated_telemetry: { type: "boolean" },
  },
  required: [
    "sample_code",
    "sample_category",
    "milestone_type",
    "lifecycle_stage",
    "organisation_code",
    "recorded_at",
  ],
  additionalProperties: false,
} as const;

export const TRACEWELL_DISCLOSABLE_CLAIMS = [
  "sample_category",
  "milestone_type",
  "lifecycle_stage",
  "organisation_code",
  "evidence_hash",
  "recorded_at",
];

export async function syncSchemaRegistry(
  authorDid: string | null,
  client: SethuClient = getSethuClient()
) {
  const [teamSchemasRes, approvedSchemasRes] = await Promise.all([
    client.listSchemas(),
    client.listApprovedSchemas(),
  ]);

  const teamSchemas = teamSchemasRes.schemas ?? [];
  const approvedSchemas = approvedSchemasRes.schemas ?? [];

  for (const s of teamSchemas) {
    await prisma.credentialSchema.upsert({
      where: { schemaId: s.schema_id },
      create: {
        schemaId: s.schema_id,
        name: s.name,
        version: s.version,
        credentialType: s.credential_type,
        authorDid: s.author_did ?? authorDid ?? "",
        jsonSchema: (s.json_schema ?? {}) as object,
        disclosable: s.disclosable ?? [],
        sethuStatus: s.status.toUpperCase(),
        isExternalShared: false,
      },
      update: {
        sethuStatus: s.status.toUpperCase(),
        disclosable: s.disclosable ?? [],
      },
    });
  }

  for (const s of approvedSchemas) {
    const isTeam = teamSchemas.some((t) => t.schema_id === s.schema_id);
    if (isTeam) continue;
    await prisma.credentialSchema.upsert({
      where: { schemaId: s.schema_id },
      create: {
        schemaId: s.schema_id,
        name: s.name,
        version: s.version,
        credentialType: s.credential_type,
        authorDid: s.author_did ?? "",
        jsonSchema: (s.json_schema ?? {}) as object,
        disclosable: s.disclosable ?? [],
        sethuStatus: s.status.toUpperCase(),
        isExternalShared: true,
      },
      update: {
        sethuStatus: s.status.toUpperCase(),
      },
    });
  }

  let tracewellSchema = teamSchemas.find(
    (s) => s.schema_id === TRACEWELL_LIFECYCLE_SCHEMA_ID
  );

  if (!tracewellSchema && authorDid) {
    try {
      tracewellSchema = await client.registerSchema({
        schema_id: TRACEWELL_LIFECYCLE_SCHEMA_ID,
        name: "TRACEWELL Sample Lifecycle Attestation",
        version: "1.0.0",
        credential_type: "SampleLifecycleAttestation",
        author_did: authorDid,
        json_schema: TRACEWELL_LIFECYCLE_JSON_SCHEMA as unknown as Record<
          string,
          unknown
        >,
        disclosable: TRACEWELL_DISCLOSABLE_CLAIMS,
      });

      await prisma.credentialSchema.upsert({
        where: { schemaId: TRACEWELL_LIFECYCLE_SCHEMA_ID },
        create: {
          schemaId: TRACEWELL_LIFECYCLE_SCHEMA_ID,
          name: "TRACEWELL Sample Lifecycle Attestation",
          version: "1.0.0",
          credentialType: "SampleLifecycleAttestation",
          authorDid,
          jsonSchema: TRACEWELL_LIFECYCLE_JSON_SCHEMA as unknown as object,
          disclosable: TRACEWELL_DISCLOSABLE_CLAIMS,
          sethuStatus: (tracewellSchema.status ?? "pending").toUpperCase(),
          isExternalShared: false,
        },
        update: {
          sethuStatus: (tracewellSchema.status ?? "pending").toUpperCase(),
        },
      });
    } catch (err) {
      if (!(err instanceof SethuApiError && err.status === 422)) {
        throw err;
      }
    }
  }

  return {
    tracewellSchemaStatus: tracewellSchema?.status ?? "not_registered",
    teamSchemasCount: teamSchemas.length,
    approvedSchemasCount: approvedSchemas.length,
  };
}

export async function ensureIssuerPermission(
  issuerDid: string,
  schemaId: string,
  organisationId?: string,
  client: SethuClient = getSethuClient()
) {
  try {
    const existing = await client.getIssuerStatus(issuerDid, schemaId);
    const record = await prisma.issuerPermission.upsert({
      where: { issuerDid_schemaId: { issuerDid, schemaId } },
      create: {
        issuerDid,
        schemaId,
        organisationId: organisationId ?? null,
        status: existing.status.toUpperCase(),
        lastCheckedAt: new Date(),
      },
      update: {
        status: existing.status.toUpperCase(),
        lastCheckedAt: new Date(),
      },
    });
    return record;
  } catch (err) {
    if (err instanceof SethuApiError && err.status === 404) {
      const requested = await client.requestIssuer({
        issuer_did: issuerDid,
        schema_id: schemaId,
      });
      return prisma.issuerPermission.upsert({
        where: { issuerDid_schemaId: { issuerDid, schemaId } },
        create: {
          issuerDid,
          schemaId,
          organisationId: organisationId ?? null,
          status: (requested.status ?? "Requested").toUpperCase(),
          lastCheckedAt: new Date(),
        },
        update: {
          status: (requested.status ?? "Requested").toUpperCase(),
          lastCheckedAt: new Date(),
        },
      });
    }
    throw err;
  }
}
