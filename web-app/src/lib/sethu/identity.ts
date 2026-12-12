import { prisma } from "@/lib/db";
import { getSethuClient, type SethuClient } from "./client";

const SANDBOX_ORG_CODES = [
  "HOSP-A",
  "COLL-DEPT",
  "TRANS-ORG",
  "LAB-B",
  "TEST-DEPT",
  "AUDIT-VERIFIER",
];

export async function ensureOrganisationDids(
  client: SethuClient = getSethuClient()
) {
  const remoteRes = await client.listDids();
  const remoteDids = remoteRes.dids ?? [];

  const orgs = await prisma.organisation.findMany({
    where: { code: { in: SANDBOX_ORG_CODES }, isActive: true },
    include: { dids: true },
  });

  const existingOrgRemote = remoteDids.filter(
    (d) => d.subject_type === "Organization"
  );

  const provisioned: Array<{
    orgCode: string;
    did: string;
    role: string;
    source: "existing_db" | "reused_sethu" | "created_sethu";
  }> = [];

  for (const org of orgs) {
    const activeDbDid = org.dids.find(
      (d) => d.subjectType === "Organization" && d.isActive
    );
    if (activeDbDid) {
      provisioned.push({
        orgCode: org.code,
        did: activeDbDid.did,
        role: activeDbDid.roleLabel,
        source: "existing_db",
      });
      continue;
    }

    const desiredRole = org.orgType === "VERIFIER" ? "verifier" : "issuer";
    // Reuse only a DID that TraceWell itself labelled for this organisation.
    // Adopting an arbitrary unlabelled DID of the same role would attach
    // another party's identity to this organisation.
    const matchedRemote = existingOrgRemote.find(
      (r) =>
        !!r.label &&
        r.label.includes(org.code) &&
        !provisioned.some((p) => p.did === r.did)
    );

    if (matchedRemote) {
      await prisma.organisationDID.upsert({
        where: { did: matchedRemote.did },
        create: {
          organisationId: org.id,
          did: matchedRemote.did,
          subjectType: "Organization",
          roleLabel: matchedRemote.role ?? desiredRole,
          label: matchedRemote.label ?? `${org.name} (${org.code})`,
          isActive: true,
          isSandboxSimulated: true,
        },
        update: {
          organisationId: org.id,
          isActive: true,
        },
      });
      provisioned.push({
        orgCode: org.code,
        did: matchedRemote.did,
        role: matchedRemote.role ?? desiredRole,
        source: "reused_sethu",
      });
      continue;
    }

    const shortLabel = `TW ${org.code}`.slice(0, 20);
    const created = await client.createDid({
      subject_type: "Organization",
      label: shortLabel,
      role: desiredRole,
    });

    await prisma.organisationDID.create({
      data: {
        organisationId: org.id,
        did: created.did,
        subjectType: "Organization",
        roleLabel: desiredRole,
        label: shortLabel,
        isActive: true,
        isSandboxSimulated: true,
      },
    });

    provisioned.push({
      orgCode: org.code,
      did: created.did,
      role: desiredRole,
      source: "created_sethu",
    });
  }

  return provisioned;
}

export async function ensureHumanDidForUser(
  userId: string,
  client: SethuClient = getSethuClient()
) {
  const existing = await prisma.organisationDID.findFirst({
    where: { userId, subjectType: "Human", isActive: true },
  });
  if (existing) return existing;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { organisation: true },
  });
  if (!user) throw new Error(`User ${userId} not found`);

  const humanLabel = `TW ${user.organisation.code}-${user.id.slice(-4)}`.slice(0, 20);
  const remoteRes = await client.listDids();
  const remoteHuman = (remoteRes.dids ?? []).find(
    // Only the DID TraceWell created for this exact user (label includes the
    // user id suffix). Unlabelled or organisation-wide DIDs are never adopted.
    (d) => d.subject_type === "Human" && d.label === humanLabel
  );

  if (remoteHuman) {
    return prisma.organisationDID.upsert({
      where: { did: remoteHuman.did },
      create: {
        organisationId: user.organisationId,
        userId: user.id,
        did: remoteHuman.did,
        subjectType: "Human",
        roleLabel: remoteHuman.role ?? "holder",
        label: remoteHuman.label ?? humanLabel,
        isActive: true,
        isSandboxSimulated: true,
      },
      update: {
        userId: user.id,
        isActive: true,
      },
    });
  }

  const created = await client.createDid({
    subject_type: "Human",
    label: humanLabel,
    role: "holder",
  });

  return prisma.organisationDID.create({
    data: {
      organisationId: user.organisationId,
      userId: user.id,
      did: created.did,
      subjectType: "Human",
      roleLabel: "holder",
      label: humanLabel,
      isActive: true,
      isSandboxSimulated: true,
    },
  });
}
