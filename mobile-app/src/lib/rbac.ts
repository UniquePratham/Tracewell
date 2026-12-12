/**
 * Role permissions, copied from the web app's `src/lib/rbac.ts` so the app only
 * offers an action the API will accept. The server is still the authority:
 * every request is checked again there. Keep this table in sync with the web.
 */

export type Role =
  | "PLATFORM_ADMIN"
  | "COLLECTION_OFFICER"
  | "TRANSPORT_PERSONNEL"
  | "LAB_RECEPTION_OFFICER"
  | "LAB_TECHNICIAN"
  | "INDEPENDENT_VERIFIER";

export type Permission =
  | "sample:register"
  | "sample:collect"
  | "sample:seal"
  | "sample:split_aliquot"
  | "sample:read"
  | "sample:process_and_test"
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

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  PLATFORM_ADMIN: [
    "sample:register",
    "sample:collect",
    "sample:seal",
    "sample:split_aliquot",
    "sample:read",
    "sample:process_and_test",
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

export function hasPermission(
  role: string | null | undefined,
  permission: Permission
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role as Role]?.includes(permission) ?? false;
}

export function hasAny(
  role: string | null | undefined,
  permissions: Permission[]
): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

/** The same names the web sign-in page uses for each role. */
export const ROLE_LABEL: Record<Role, string> = {
  PLATFORM_ADMIN: "Platform admin",
  COLLECTION_OFFICER: "Collection officer",
  TRANSPORT_PERSONNEL: "Transport",
  LAB_RECEPTION_OFFICER: "Lab reception",
  LAB_TECHNICIAN: "Lab technician",
  INDEPENDENT_VERIFIER: "Verifier",
};

export function roleLabel(role: string | null | undefined): string {
  if (!role) return "";
  return ROLE_LABEL[role as Role] ?? humanize(role);
}

/** Demo accounts, as listed on the web sign-in page. The password is typed. */
/**
 * Seeded demo accounts, matching the web login page. Every seeded account shares
 * one password, so the sign-in screen can fill it and the visitor only has to
 * pick a role.
 */
export const DEMO_PASSWORD = "TracewellDemo#2026";

export const DEMO_ACCOUNTS: Array<{
  role: string;
  org: string;
  email: string;
  password: string;
  icon: "clipboard-outline" | "car-outline" | "cube-outline" | "flask-outline" | "shield-checkmark-outline" | "person-circle-outline";
}> = [
  { role: "Collection officer", org: "Hospital A", email: "collector@hospital-a.demo", password: DEMO_PASSWORD, icon: "clipboard-outline" },
  { role: "Transport", org: "ColdChain", email: "courier@transport.demo", password: DEMO_PASSWORD, icon: "car-outline" },
  { role: "Lab reception", org: "Lab B", email: "reception@lab-b.demo", password: DEMO_PASSWORD, icon: "cube-outline" },
  { role: "Lab technician", org: "Lab B", email: "tech@lab-b.demo", password: DEMO_PASSWORD, icon: "flask-outline" },
  { role: "Verifier", org: "Audit authority", email: "verifier@audit.demo", password: DEMO_PASSWORD, icon: "shield-checkmark-outline" },
  { role: "Platform admin", org: "Governance", email: "admin@tracewell.demo", password: DEMO_PASSWORD, icon: "person-circle-outline" },
];

/* ------------------------------------------------------------------------ */
/* Lifecycle, from the web's `src/lib/custody/lifecycle.ts`.                 */
/* ------------------------------------------------------------------------ */

export const LIFECYCLE_STAGES = [
  "REGISTERED",
  "COLLECTED",
  "SEALED",
  "DISPATCHED",
  "IN_TRANSIT",
  "RECEIVED",
  "VERIFIED",
  "PROCESSING",
  "TESTED",
  "RESULT_PUBLISHED",
  "ARCHIVED",
] as const;

export type LifecycleStage = (typeof LIFECYCLE_STAGES)[number];

export const NEXT_STAGE: Partial<Record<string, LifecycleStage>> = {
  REGISTERED: "COLLECTED",
  COLLECTED: "SEALED",
  SEALED: "DISPATCHED",
  DISPATCHED: "IN_TRANSIT",
  IN_TRANSIT: "RECEIVED",
  RECEIVED: "VERIFIED",
  VERIFIED: "PROCESSING",
  PROCESSING: "TESTED",
  TESTED: "RESULT_PUBLISHED",
  RESULT_PUBLISHED: "ARCHIVED",
};

/**
 * The permission the API requires to move a sample into each stage, from
 * `PATCH /api/samples/[id]`. Reception holds `transfer:receive`, not
 * `sample:process_and_test`, so it cannot move a sample to VERIFIED.
 */
export const STAGE_PERMISSION: Partial<Record<string, Permission>> = {
  COLLECTED: "sample:collect",
  SEALED: "sample:seal",
  DISPATCHED: "transfer:initiate",
  IN_TRANSIT: "transfer:pickup",
  RECEIVED: "transfer:receive",
  VERIFIED: "sample:process_and_test",
  PROCESSING: "sample:process_and_test",
  TESTED: "sample:process_and_test",
  RESULT_PUBLISHED: "sample:process_and_test",
  ARCHIVED: "sample:archive",
};

/**
 * Stages that are reached through a custody handover rather than a direct
 * advance. The web offers the button anyway; the app points the operator to
 * the handover so the courier pickup and the receiving scan are recorded.
 */
export const HANDOVER_STAGES = new Set(["DISPATCHED", "IN_TRANSIT", "RECEIVED"]);

/* ------------------------------------------------------------------------ */
/* Sethu phase vocabulary, from the web's `src/lib/sethu/state.ts`.          */
/* ------------------------------------------------------------------------ */

export type SethuPhase = "NOT_STARTED" | "QUEUED" | "SUBMITTED" | "CONFIRMED" | "FAILED";

const PHASE_VIEW: Record<
  SethuPhase,
  { label: string; detail: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }
> = {
  NOT_STARTED: {
    label: "Not started",
    detail: "No Sethu work has been queued for this record.",
    tone: "neutral",
  },
  QUEUED: {
    label: "Queued locally",
    detail: "Saved in TRACEWELL and waiting for the outbox worker. Not yet sent to Sethu.",
    tone: "warning",
  },
  SUBMITTED: {
    label: "Submitted",
    detail: "Sent to Sethu and awaiting a ledger response.",
    tone: "info",
  },
  CONFIRMED: {
    label: "Confirmed on ledger",
    detail: "Sethu accepted the write and returned a ledger reference.",
    tone: "success",
  },
  FAILED: {
    label: "Failed",
    detail: "Sethu rejected the write or the job exhausted its retries.",
    tone: "danger",
  },
};

export function assetPhase(syncStatus: string | null | undefined): SethuPhase {
  switch ((syncStatus ?? "").toUpperCase()) {
    case "QUEUED":
      return "QUEUED";
    case "SUBMITTED":
    case "PROCESSING":
      return "SUBMITTED";
    case "REGISTERED":
    case "TRANSFERRED":
    case "COMMITTED":
      return "CONFIRMED";
    case "FAILED":
    case "DEAD_LETTER":
      return "FAILED";
    default:
      return "NOT_STARTED";
  }
}

export function sethuPhaseView(phase: SethuPhase) {
  return { phase, ...PHASE_VIEW[phase] };
}

/** "MISSING_EVIDENCE" → "Missing evidence", as the web charts label keys. */
export function humanize(key: string): string {
  const s = key.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const EVIDENCE_TYPES = [
  "SEAL_EVIDENCE",
  "PHOTOGRAPH",
  "DOCUMENT",
  "CALIBRATION_RECORD",
  "TEST_REPORT",
  "HANDOVER_ACK",
] as const;
