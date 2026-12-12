/**
 * Sethu work moves through local and remote states that must never be
 * conflated. A queued local row is not ledger confirmation, and a failed job is
 * not "pending". These helpers give the UI one vocabulary for both.
 */

export type SethuPhase =
  | "NOT_STARTED"
  | "QUEUED"
  | "SUBMITTED"
  | "CONFIRMED"
  | "FAILED";

export interface SethuPhaseView {
  phase: SethuPhase;
  label: string;
  detail: string;
  tone: "neutral" | "info" | "success" | "warning" | "danger";
}

const PHASE_VIEW: Record<SethuPhase, Omit<SethuPhaseView, "phase">> = {
  NOT_STARTED: {
    label: "Not started",
    detail: "No Sethu work has been queued for this record.",
    tone: "neutral",
  },
  QUEUED: {
    label: "Queued locally",
    detail:
      "Saved in TRACEWELL and waiting for the outbox worker. Not yet sent to Sethu.",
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

export function sethuPhaseView(phase: SethuPhase): SethuPhaseView {
  return { phase, ...PHASE_VIEW[phase] };
}

/**
 * Maps a local `SampleAsset.syncStatus` to a phase. The stored values are
 * QUEUED / REGISTERED / TRANSFERRED; only a value written after a successful
 * Sethu call counts as confirmed.
 */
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

/**
 * Maps a local `Credential.status` to a phase. A credential is only confirmed
 * once Sethu returned an id for it.
 */
export function credentialPhase(
  status: string | null | undefined,
  sethuCredentialId: string | null | undefined
): SethuPhase {
  const s = (status ?? "").toUpperCase();
  if (s === "FAILED" || s === "DEAD_LETTER") return "FAILED";
  if (s === "ACTIVE" || s === "SUSPENDED" || s === "REVOKED") {
    return sethuCredentialId ? "CONFIRMED" : "SUBMITTED";
  }
  if (s === "QUEUED" || s === "PENDING" || s === "PENDING_SETHU") return "QUEUED";
  if (s === "SUBMITTED" || s === "PROCESSING") return "SUBMITTED";
  return "NOT_STARTED";
}

/**
 * Turns an outbox job into a phase plus the retry detail an operator needs to
 * decide whether to flush the queue or fix a configuration problem.
 */
export function outboxPhaseView(job: {
  status: string;
  attempts: number;
  maxAttempts?: number;
  lastError: string | null;
  lastHttpStatus: number | null;
}): SethuPhaseView & { retryHint: string | null } {
  const status = job.status.toUpperCase();
  let phase: SethuPhase;
  if (status === "COMPLETED") phase = "CONFIRMED";
  else if (status === "PROCESSING") phase = "SUBMITTED";
  else if (status === "FAILED" || status === "DEAD_LETTER") phase = "FAILED";
  else phase = "QUEUED";

  const view = sethuPhaseView(phase);
  const retryHint =
    phase === "FAILED"
      ? [
          job.lastHttpStatus ? `HTTP ${job.lastHttpStatus}` : null,
          job.lastError,
          job.maxAttempts
            ? `${job.attempts}/${job.maxAttempts} attempts`
            : `${job.attempts} attempts`,
        ]
          .filter(Boolean)
          .join(" · ")
      : null;

  return { ...view, retryHint };
}
