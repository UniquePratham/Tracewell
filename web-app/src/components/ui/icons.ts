import {
  Activity,
  Archive,
  BadgeCheck,
  BadgeX,
  Ban,
  BellRing,
  Boxes,
  Building2,
  CalendarClock,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleX,
  Clock,
  ClockAlert,
  Database,
  FileCheck2,
  FileSearch,
  FileX2,
  Fingerprint,
  FlaskConical,
  Gauge,
  GitBranch,
  Hash,
  Inbox,
  KeyRound,
  Layers,
  Link2,
  Link2Off,
  Lock,
  LockOpen,
  MapPin,
  Microscope,
  PackageCheck,
  PackageX,
  QrCode,
  Radar,
  ScanLine,
  Server,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Thermometer,
  ThermometerSun,
  Timer,
  TriangleAlert,
  Truck,
  Users,
  Waypoints,
  type LucideIcon,
} from "lucide-react";

/**
 * One icon per concept, so the same idea never gets two different glyphs.
 *
 * Every icon here is decorative: it sits beside a text label that carries the
 * meaning. Nothing in this map is used as the only signal for a state, which
 * keeps the UI readable for a screen reader and for colour-blind users.
 */

/** Lifecycle stages, in order. */
export const STAGE_ICON: Record<string, LucideIcon> = {
  REGISTERED: CircleDot,
  COLLECTED: FlaskConical,
  SEALED: Lock,
  DISPATCHED: Truck,
  IN_TRANSIT: Truck,
  RECEIVED: Inbox,
  VERIFIED: BadgeCheck,
  PROCESSING: Microscope,
  TESTED: Gauge,
  RESULT_PUBLISHED: FileCheck2,
  ARCHIVED: Archive,
};

/** The ten error-prevention rules. */
export const RULE_ICON: Record<string, LucideIcon> = {
  SAMPLE_ID_MISMATCH: ScanLine,
  DUPLICATE_REGISTRATION: Boxes,
  MISSING_ACKNOWLEDGEMENT: ClockAlert,
  BROKEN_SEAL: LockOpen,
  INVALID_LIFECYCLE_TRANSITION: Ban,
  UNSUITABLE_STORAGE_CONDITIONS: ThermometerSun,
  UNAUTHORISED_ORGANISATION: Building2,
  MISSING_EVIDENCE: FileX2,
  DUPLICATE_ACTIONS: Layers,
  LINEAGE_INCONSISTENCY: GitBranch,
};

/** Incident severity. */
export const SEVERITY_ICON: Record<string, LucideIcon> = {
  LOW: CircleAlert,
  MEDIUM: TriangleAlert,
  HIGH: ShieldAlert,
  CRITICAL: ShieldX,
};

/** Resolution state of an incident. */
export const RESOLUTION_ICON: Record<string, LucideIcon> = {
  OPEN: CircleAlert,
  IN_REVIEW: Clock,
  RESOLVED: CircleCheck,
  DISMISSED: CircleX,
};

/** Sethu / ledger phase. */
export const PHASE_ICON: Record<string, LucideIcon> = {
  NOT_STARTED: CircleDashed,
  QUEUED: Clock,
  SUBMITTED: Radar,
  CONFIRMED: BadgeCheck,
  FAILED: BadgeX,
};

/** Verification / trust state on a sample. */
export const TRUST_ICON: Record<string, LucideIcon> = {
  UNVERIFIED: CircleDashed,
  PENDING_SETHU: Clock,
  VERIFIED: ShieldCheck,
  SUSPENDED: ShieldAlert,
  REVOKED: ShieldX,
  FAILED: BadgeX,
};

/** Evidence and artefact kinds. */
export const EVIDENCE_ICON: Record<string, LucideIcon> = {
  PHOTOGRAPH: ScanLine,
  DOCUMENT: FileSearch,
  SEAL_EVIDENCE: Lock,
  HANDOVER_ACK: FileCheck2,
  CALIBRATION_RECORD: Gauge,
  TEST_REPORT: FileCheck2,
  SENSOR_READING: Thermometer,
};

/** Transfer / handover state. */
export const TRANSFER_ICON: Record<string, LucideIcon> = {
  PENDING: Clock,
  ACCEPTED: PackageCheck,
  REJECTED: PackageX,
  EXPIRED: ClockAlert,
  DISPUTED: TriangleAlert,
};

/** Outbox job kinds. */
export const JOB_ICON: Record<string, LucideIcon> = {
  REGISTER_ASSET: Database,
  TRANSFER_ASSET: Waypoints,
  ISSUE_CREDENTIAL: KeyRound,
  REVOKE_CREDENTIAL: Link2Off,
  SUSPEND_CREDENTIAL: ShieldAlert,
  REINSTATE_CREDENTIAL: Link2,
};

/** Generic status glyphs used where a specific map does not apply. */
export const STATUS_ICON: Record<string, LucideIcon> = {
  OK: CircleCheck,
  SUCCESS: CircleCheck,
  ACTIVE: CircleCheck,
  APPROVED: BadgeCheck,
  COMPLETED: CircleCheck,
  VALID: CircleCheck,
  CHECKING: CircleDashed,
  PENDING: Clock,
  QUEUED: Clock,
  REQUESTED: Clock,
  DEGRADED: TriangleAlert,
  RATE_LIMITED: ClockAlert,
  UNREACHABLE: CircleX,
  FAILED: CircleX,
  BROKEN: CircleX,
  INVALID: CircleX,
  REVOKED: ShieldX,
  DEAD_LETTER: CircleX,
  KEY_PAUSED: ShieldAlert,
};

/** Domain concepts used in headings and empty states. */
export const CONCEPT_ICON = {
  sample: Fingerprint,
  custody: Waypoints,
  evidence: FileSearch,
  telemetry: Thermometer,
  credential: KeyRound,
  asset: Database,
  lineage: GitBranch,
  organisation: Building2,
  user: Users,
  audit: FileSearch,
  hash: Hash,
  qr: QrCode,
  server: Server,
  activity: Activity,
  alert: BellRing,
  location: MapPin,
  schedule: CalendarClock,
  timer: Timer,
  check: Check,
} as const satisfies Record<string, LucideIcon>;

/**
 * Resolves the best icon for a status string, falling back through the
 * specific maps before the generic one. Returns null when nothing matches, so
 * callers can render text alone rather than a misleading glyph.
 */
export function iconForStatus(status: string): LucideIcon | null {
  const key = status.toUpperCase();
  return (
    STAGE_ICON[key] ??
    PHASE_ICON[key] ??
    TRUST_ICON[key] ??
    TRANSFER_ICON[key] ??
    RESOLUTION_ICON[key] ??
    STATUS_ICON[key] ??
    null
  );
}
