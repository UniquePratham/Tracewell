import type { Prisma, PrismaClient, UserRole } from "@prisma/client";
import { sampleRefWhere } from "@/lib/sample-code";

export type Permission =
  | "sample:register"
  | "sample:collect"
  | "sample:seal"
  | "sample:split_aliquot"
  | "sample:read"
  | "sample:process_and_test"
  | "sample:verify_arrival"
  | "sample:archive"
  | "transfer:initiate"
  | "transfer:pickup"
  | "transfer:receive"
  | "evidence:upload"
  | "evidence:read"
  | "incident:resolve"
  | "incident:read"
  | "sethu:manage"
  | "sethu:issue_credential"
  | "sethu:revoke_credential"
  | "verify:run"
  | "admin:organisations"
  | "admin:audit_logs"
  | "admin:templates";

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  PLATFORM_ADMIN: [
    "sample:register",
    "sample:collect",
    "sample:seal",
    "sample:split_aliquot",
    "sample:read",
    "sample:process_and_test",
    "sample:verify_arrival",
    "sample:archive",
    "transfer:initiate",
    "transfer:pickup",
    "transfer:receive",
    "evidence:upload",
    "evidence:read",
    "incident:resolve",
    "incident:read",
    "sethu:manage",
    "sethu:issue_credential",
    "sethu:revoke_credential",
    "verify:run",
    "admin:organisations",
    "admin:audit_logs",
    "admin:templates",
  ],
  COLLECTION_OFFICER: [
    "sample:register",
    "sample:collect",
    "sample:seal",
    "sample:read",
    "transfer:initiate",
    "evidence:upload",
    "evidence:read",
    "incident:read",
    "incident:resolve",
    "sethu:issue_credential",
    "verify:run",
  ],
  TRANSPORT_PERSONNEL: [
    "sample:read",
    "transfer:pickup",
    "evidence:upload",
    "evidence:read",
    "incident:read",
    "sethu:issue_credential",
    "verify:run",
  ],
  LAB_RECEPTION_OFFICER: [
    "sample:read",
    // Seal, label and identity check on arrival (RECEIVED -> VERIFIED).
    "sample:verify_arrival",
    "transfer:receive",
    "transfer:initiate",
    "evidence:upload",
    "evidence:read",
    "incident:read",
    "incident:resolve",
    "sethu:issue_credential",
    "verify:run",
  ],
  LAB_TECHNICIAN: [
    "sample:read",
    "sample:split_aliquot",
    "sample:process_and_test",
    "sample:archive",
    "transfer:initiate",
    "evidence:upload",
    "evidence:read",
    "incident:read",
    "incident:resolve",
    "sethu:issue_credential",
    "verify:run",
  ],
  INDEPENDENT_VERIFIER: [
    "sample:read",
    "evidence:read",
    "incident:read",
    "verify:run",
    "admin:audit_logs",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAccessSampleForOrg(params: {
  role: UserRole;
  userOrgId: string;
  sampleCollectionOrgId: string;
  sampleCurrentOrgId: string | null;
  involvedOrgIds?: string[];
}): boolean {
  if (
    params.role === "PLATFORM_ADMIN" ||
    params.role === "INDEPENDENT_VERIFIER"
  ) {
    return true;
  }
  if (
    params.userOrgId === params.sampleCollectionOrgId ||
    params.userOrgId === params.sampleCurrentOrgId
  ) {
    return true;
  }
  return params.involvedOrgIds?.includes(params.userOrgId) ?? false;
}

/**
 * Loads the minimum sample fields needed for an organisation access decision.
 * Returns null when the sample does not exist so callers can answer 404.
 */
export async function loadSampleAccessContext(
  db: Pick<PrismaClient, "sample">,
  idOrCode: string
) {
  return db.sample.findFirst({
    where: sampleRefWhere(idOrCode),
    select: {
      id: true,
      sampleCode: true,
      collectionOrgId: true,
      currentOrgId: true,
      currentStage: true,
      sealIntact: true,
      transfers: {
        select: {
          fromOrgId: true,
          toOrgId: true,
          status: true,
          // The carrier is a party too: it acknowledges the pickup.
          acknowledgements: { select: { actorOrgId: true } },
        },
      },
    },
  });
}

export type SampleAccessContext = NonNullable<
  Awaited<ReturnType<typeof loadSampleAccessContext>>
>;

/**
 * Prisma filter for "samples this organisation may see". Returns null for
 * platform-wide roles, which means "no filter".
 */
export function sampleScopeForUser(user: {
  role: UserRole;
  organisationId: string;
}): Prisma.SampleWhereInput | null {
  if (user.role === "PLATFORM_ADMIN" || user.role === "INDEPENDENT_VERIFIER") {
    return null;
  }
  return {
    OR: [
      { collectionOrgId: user.organisationId },
      { currentOrgId: user.organisationId },
      {
        transfers: {
          some: {
            OR: [
              { fromOrgId: user.organisationId },
              { toOrgId: user.organisationId },
              // A courier that carried the sample keeps read access to it.
              { acknowledgements: { some: { actorOrgId: user.organisationId } } },
            ],
          },
        },
      },
    ],
  };
}

/**
 * Which error incidents a user may list. Shared by the Incident Centre and the
 * dashboard so both always show the same numbers. `null` means unrestricted.
 */
export function incidentScopeForUser(user: {
  role: UserRole;
  organisationId: string;
}): Prisma.ErrorIncidentWhereInput | null {
  if (user.role === "PLATFORM_ADMIN" || user.role === "INDEPENDENT_VERIFIER") {
    return null;
  }
  return {
    OR: [
      { organisationId: user.organisationId },
      { sample: { currentOrgId: user.organisationId } },
      { sample: { collectionOrgId: user.organisationId } },
    ],
  };
}

/**
 * Which custody transfers a user may list: the transfer tasks they can act on
 * in the transfer's current state, and nothing else. Shared by the Transfers
 * list and the dashboard, and applied in the database query so the JSON never
 * carries tasks for someone who cannot act on them.
 *
 * - Awaiting pickup (pending, no carrier yet, not expired): roles that may pick
 *   up, i.e. transport personnel.
 * - In transit, awaiting receipt (picked up, pending, not expired): roles that
 *   may receive, and only in the organisation the transfer is addressed to.
 * - Everyone else, including the sender once it is sent, sees no transfer
 *   tasks; custody history stays on the sample's own timeline.
 *
 * Platform admin and the independent verifier get `null` (everything; the
 * verifier read-only, since it holds no transfer permission).
 */
export function transferScopeForUser(
  user: { role: UserRole; organisationId: string },
  now: Date = new Date()
): Prisma.CustodyTransferWhereInput | null {
  if (user.role === "PLATFORM_ADMIN" || user.role === "INDEPENDENT_VERIFIER") {
    return null;
  }
  const open = { status: "PENDING" as const, expiresAt: { gt: now } };
  const tasks: Prisma.CustodyTransferWhereInput[] = [];
  if (hasPermission(user.role, "transfer:pickup")) {
    tasks.push({ ...open, acknowledgements: { none: { decision: "CARRIER_PICKUP" as const } } });
  }
  if (hasPermission(user.role, "transfer:receive")) {
    // Receipt comes after the courier's pickup (in transit, awaiting receipt).
    tasks.push({
      ...open,
      toOrgId: user.organisationId,
      acknowledgements: { some: { decision: "CARRIER_PICKUP" as const } },
    });
  }
  // No transfer task for this role: match nothing.
  if (tasks.length === 0) return { id: { in: [] } };
  return { OR: tasks };
}

/**
 * What a user's History shows: handovers their organisation sent, carried or
 * received (it has an acknowledgement on them: SENDER, TRANSPORT or RECEIVER),
 * and custody steps recorded by people in their organisation. Read only and
 * never another organisation's work; admin and verifier see everything.
 */
export function historyScopeForUser(user: { role: UserRole; organisationId: string }): {
  all: boolean;
  transfers: Prisma.CustodyTransferWhereInput;
  events: Prisma.SampleEventWhereInput;
} {
  if (user.role === "PLATFORM_ADMIN" || user.role === "INDEPENDENT_VERIFIER") {
    return { all: true, transfers: {}, events: {} };
  }
  return {
    all: false,
    transfers: { acknowledgements: { some: { actorOrgId: user.organisationId } } },
    events: { actorUser: { organisationId: user.organisationId } },
  };
}

/**
 * Which permission a stage advance needs. Shared by the stage API and the
 * sample page, so the page only offers the advance to a role that can do it.
 */
export const STAGE_PERMISSION = {
  COLLECTED: "sample:collect",
  SEALED: "sample:seal",
  DISPATCHED: "transfer:initiate",
  IN_TRANSIT: "transfer:pickup",
  RECEIVED: "transfer:receive",
  VERIFIED: "sample:verify_arrival",
  PROCESSING: "sample:process_and_test",
  TESTED: "sample:process_and_test",
  RESULT_PUBLISHED: "sample:process_and_test",
  ARCHIVED: "sample:archive",
} as const satisfies Partial<Record<LifecycleStageName, Permission>>;

type LifecycleStageName =
  | "REGISTERED" | "COLLECTED" | "SEALED" | "DISPATCHED" | "IN_TRANSIT" | "RECEIVED"
  | "VERIFIED" | "PROCESSING" | "TESTED" | "RESULT_PUBLISHED" | "ARCHIVED";

/** Who does each stage, for the "waiting for" note shown to everyone else. */
export const STAGE_ACTOR_LABEL: Record<keyof typeof STAGE_PERMISSION, string> = {
  COLLECTED: "the collection officer",
  SEALED: "the collection officer",
  DISPATCHED: "the organisation holding the sample",
  IN_TRANSIT: "the courier",
  RECEIVED: "lab reception at the receiving lab",
  VERIFIED: "lab reception",
  PROCESSING: "the lab technician",
  TESTED: "the lab technician",
  RESULT_PUBLISHED: "the lab technician",
  ARCHIVED: "the lab technician",
};

/**
 * May this user advance a sample to `nextStage` from where it is now? Used
 * only to decide what the page shows; the stage API still makes the decision.
 * Pickup and receipt happen at another organisation, so for those two the
 * role is enough; every other stage is done by the organisation holding it.
 */
export function canAdvanceStage(
  user: { role: UserRole; organisationId: string },
  nextStage: string,
  holderOrgId: string,
  /** Organisations an open handover of this sample is addressed to. */
  receivingOrgIds?: string[]
): boolean {
  const perm = STAGE_PERMISSION[nextStage as keyof typeof STAGE_PERMISSION];
  if (!perm || !hasPermission(user.role, perm)) return false;
  if (user.role === "PLATFORM_ADMIN") return true;
  if (nextStage === "IN_TRANSIT") return true;
  if (nextStage === "RECEIVED") {
    return receivingOrgIds ? receivingOrgIds.includes(user.organisationId) : true;
  }
  return user.organisationId === holderOrgId;
}

/**
 * Single source of truth for "may this session touch this sample?".
 *
 * Every route that takes a sample identifier must call this before reading or
 * mutating sample-scoped data. Without it a valid session in one organisation
 * can read or advance another organisation's samples by guessing an id.
 */
export function assertSampleAccess(
  user: { role: UserRole; organisationId: string },
  sample: Pick<SampleAccessContext, "collectionOrgId" | "currentOrgId"> & {
    transfers: Array<{ fromOrgId: string; toOrgId: string; acknowledgements?: Array<{ actorOrgId: string }> }>;
  }
): boolean {
  return canAccessSampleForOrg({
    role: user.role,
    userOrgId: user.organisationId,
    sampleCollectionOrgId: sample.collectionOrgId,
    sampleCurrentOrgId: sample.currentOrgId,
    involvedOrgIds: involvedOrgIdsOf(sample.transfers),
  });
}

/** Every organisation that took part in a sample's handovers, carriers included. */
export function involvedOrgIdsOf(
  transfers: Array<{ fromOrgId: string; toOrgId: string; acknowledgements?: Array<{ actorOrgId: string }> }>
): string[] {
  return transfers.flatMap((t) => [
    t.fromOrgId,
    t.toOrgId,
    ...(t.acknowledgements ?? []).map((a) => a.actorOrgId),
  ]);
}

/** Organisations an open handover of this sample is addressed to. */
export function openReceivingOrgIds(
  transfers: Array<{ toOrgId: string; status: string }>
): string[] {
  return transfers.filter((t) => t.status === "PENDING").map((t) => t.toOrgId);
}
