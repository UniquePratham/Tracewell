import type {
  ErrorRuleType,
  EvidenceType,
  IncidentSeverity,
  LifecycleStage,
  OrganisationType,
} from "@prisma/client";
import { isValidLifecycleTransition } from "@/lib/custody/lifecycle";

export type RuleCheckResult =
  | { ok: true }
  | {
      ok: false;
      errorType: ErrorRuleType;
      severity: IncidentSeverity;
      whatWentWrong: string;
      whyBlocked: string;
      howToResolve: string;
      context?: Record<string, unknown>;
    };

// ERROR 1 — SAMPLE ID MISMATCH
export function evaluateSampleIdMismatch(
  expectedSampleCode: string,
  scannedSampleCode: string
): RuleCheckResult {
  const expected = expectedSampleCode.trim().toUpperCase();
  const scanned = scannedSampleCode.trim().toUpperCase();
  if (expected === scanned) return { ok: true };
  return {
    ok: false,
    errorType: "SAMPLE_ID_MISMATCH",
    severity: "CRITICAL",
    whatWentWrong: `Expected sample ${expected}, but scanned ${scanned || "<empty>"}.`,
    whyBlocked:
      "Accepting a mismatched sample would corrupt downstream laboratory testing and misattribute results.",
    howToResolve:
      "Verify the physical container label and QR code, rescan the expected sample, or reject/dispute the transfer and open an authorised incident resolution.",
    context: { expectedSampleCode: expected, scannedSampleCode: scanned },
  };
}

// ERROR 2 — DUPLICATE REGISTRATION
export function evaluateDuplicateRegistration(matches: Array<{
  sampleCode: string;
  matchedOn: string;
}>): RuleCheckResult {
  if (matches.length === 0) return { ok: true };
  const summary = matches
    .map((m) => `${m.sampleCode} (${m.matchedOn})`)
    .join(", ");
  return {
    ok: false,
    errorType: "DUPLICATE_REGISTRATION",
    severity: "HIGH",
    whatWentWrong: `Potential duplicate sample registration detected matching: ${summary}.`,
    whyBlocked:
      "TRACEWELL blocks duplicate registrations and never auto-merges samples based on similarity to prevent silent sample mix-ups.",
    howToResolve:
      "Inspect the existing sample Digital Twin. Use the existing sample record, or register with distinct verified seal/reference identifiers if this is a separate physical specimen.",
    context: { matches },
  };
}

// ERROR 3 — MISSING ACKNOWLEDGEMENT
export function evaluateMissingAcknowledgement(
  pendingTransfers: Array<{ transferRef: string; status: string }>
): RuleCheckResult {
  const unack = pendingTransfers.filter((t) => t.status === "PENDING");
  if (unack.length === 0) return { ok: true };
  return {
    ok: false,
    errorType: "MISSING_ACKNOWLEDGEMENT",
    severity: "HIGH",
    whatWentWrong: `Sample has unacknowledged pending transfer(s): ${unack
      .map((t) => t.transferRef)
      .join(", ")}.`,
    whyBlocked:
      "A dispatched sample cannot be automatically marked received or processed without explicit receiver verification and two-party acknowledgement.",
    howToResolve:
      "Have the receiving organisation scan the transfer QR code on the Receive Transfer page and submit explicit acceptance.",
    context: { pendingTransfers: unack },
  };
}

// ERROR 4 — BROKEN SEAL
export function evaluateBrokenSeal(params: {
  expectedSealId: string | null | undefined;
  observedSealId: string | null | undefined;
  sealIntact: boolean;
}): RuleCheckResult {
  if (!params.sealIntact) {
    return {
      ok: false,
      errorType: "BROKEN_SEAL",
      severity: "CRITICAL",
      whatWentWrong: "Physical tamper-evident seal was reported broken or compromised.",
      whyBlocked:
        "Samples with broken seals cannot proceed through normal reception or testing without authorised QA review.",
      howToResolve:
        "Quarantine the specimen, upload photographic seal evidence, and have an authorised officer resolve or reject the transfer.",
      context: {
        expectedSealId: params.expectedSealId ?? null,
        observedSealId: params.observedSealId ?? null,
        sealIntact: false,
      },
    };
  }
  if (
    params.expectedSealId &&
    params.observedSealId &&
    params.expectedSealId.trim().toUpperCase() !==
      params.observedSealId.trim().toUpperCase()
  ) {
    return {
      ok: false,
      errorType: "BROKEN_SEAL",
      severity: "CRITICAL",
      whatWentWrong: `Seal ID mismatch: expected "${params.expectedSealId}", observed "${params.observedSealId}".`,
      whyBlocked:
        "A mismatched seal ID indicates potential container substitution or undocumented re-sealing.",
      howToResolve:
        "Do not process the sample. Document the observed seal with evidence and escalate in the Incident Centre.",
      context: {
        expectedSealId: params.expectedSealId,
        observedSealId: params.observedSealId,
        sealIntact: params.sealIntact,
      },
    };
  }
  return { ok: true };
}

// ERROR 5 — INVALID LIFECYCLE TRANSITION
export function evaluateInvalidLifecycleTransition(
  currentStage: LifecycleStage,
  targetStage: LifecycleStage
): RuleCheckResult {
  if (isValidLifecycleTransition(currentStage, targetStage)) {
    return { ok: true };
  }
  return {
    ok: false,
    errorType: "INVALID_LIFECYCLE_TRANSITION",
    severity: "HIGH",
    whatWentWrong: `Invalid lifecycle transition requested: ${currentStage} -> ${targetStage}.`,
    whyBlocked:
      "Mandatory chain-of-custody stages cannot be skipped or reversed without breaking sample traceability.",
    howToResolve:
      "Complete the next required stage in sequence before advancing to the target stage.",
    context: { currentStage, targetStage },
  };
}

// ERROR 6 — UNSUITABLE STORAGE CONDITIONS
export function evaluateStorageConditions(params: {
  temperatureC: number;
  minTempC: number | null;
  maxTempC: number | null;
  isSimulated: boolean;
}): RuleCheckResult {
  const tooCold =
    params.minTempC !== null && params.temperatureC < params.minTempC;
  const tooHot =
    params.maxTempC !== null && params.temperatureC > params.maxTempC;
  if (!tooCold && !tooHot) return { ok: true };

  const label = params.isSimulated ? "[SIMULATED TELEMETRY] " : "";
  return {
    ok: false,
    errorType: "UNSUITABLE_STORAGE_CONDITIONS",
    severity: "HIGH",
    whatWentWrong: `${label}Recorded temperature ${params.temperatureC}°C is outside configured range [${
      params.minTempC ?? "-∞"
    }°C, ${params.maxTempC ?? "+∞"}°C].`,
    whyBlocked:
      "Thermal excursion can degrade biological, chemical, or food specimens and invalidate analytical results.",
    howToResolve:
      "Inspect sample stability, move specimen to compliant storage, and record an authorised QA assessment before proceeding with testing.",
    context: {
      temperatureC: params.temperatureC,
      minTempC: params.minTempC,
      maxTempC: params.maxTempC,
      isSimulated: params.isSimulated,
    },
  };
}

// ERROR 7 — UNAUTHORISED ORGANISATION
export function evaluateUnauthorisedOrganisation(params: {
  orgId: string;
  orgCode: string;
  orgType: OrganisationType;
  isActive: boolean;
  isAuthorised: boolean;
  allowedOrgTypes?: OrganisationType[];
}): RuleCheckResult {
  if (!params.isActive || !params.isAuthorised) {
    return {
      ok: false,
      errorType: "UNAUTHORISED_ORGANISATION",
      severity: "CRITICAL",
      whatWentWrong: `Organisation ${params.orgCode} (${params.orgType}) is not active or not authorised in TRACEWELL.`,
      whyBlocked:
        "Custody transfers and sample operations are restricted to authorised, verified organisations.",
      howToResolve:
        "Select an authorised receiving organisation or ask a Platform Administrator to verify and authorise the organisation.",
      context: { orgId: params.orgId, orgCode: params.orgCode },
    };
  }
  if (
    params.allowedOrgTypes &&
    params.allowedOrgTypes.length > 0 &&
    !params.allowedOrgTypes.includes(params.orgType)
  ) {
    return {
      ok: false,
      errorType: "UNAUTHORISED_ORGANISATION",
      severity: "HIGH",
      whatWentWrong: `Organisation type ${params.orgType} (${params.orgCode}) is not permitted for this sample workflow template.`,
      whyBlocked:
        "Workflow policy restricts this sample category to approved organisation types.",
      howToResolve:
        "Route the sample to an authorised organisation type listed in the workflow template.",
      context: {
        orgId: params.orgId,
        orgCode: params.orgCode,
        orgType: params.orgType,
        allowedOrgTypes: params.allowedOrgTypes,
      },
    };
  }
  return { ok: true };
}

// ERROR 8 — MISSING EVIDENCE
export function evaluateMissingEvidence(params: {
  targetStage: LifecycleStage;
  requiredEvidenceTypes: EvidenceType[];
  presentEvidenceTypes: EvidenceType[];
}): RuleCheckResult {
  const presentSet = new Set(params.presentEvidenceTypes);
  const missing = params.requiredEvidenceTypes.filter(
    (req) => !presentSet.has(req)
  );
  if (missing.length === 0) return { ok: true };

  return {
    ok: false,
    errorType: "MISSING_EVIDENCE",
    severity: "HIGH",
    whatWentWrong: `Mandatory evidence missing before entering ${params.targetStage}: ${missing.join(", ")}.`,
    whyBlocked:
      "Critical lifecycle milestones require verifiable supporting evidence encrypted and hashed in the evidence vault.",
    howToResolve:
      `Upload the missing evidence (${missing.join(", ")}) to the sample Digital Twin and retry the transition.`,
    context: {
      targetStage: params.targetStage,
      missingEvidenceTypes: missing,
    },
  };
}

// ERROR 9 — DUPLICATE ACTIONS (Idempotency)
export function evaluateDuplicateAction(params: {
  idempotencyKey: string;
  scope: string;
  existingRequestHash: string | null;
  incomingRequestHash: string;
}): RuleCheckResult {
  if (!params.existingRequestHash) return { ok: true };
  if (params.existingRequestHash === params.incomingRequestHash) {
    return {
      ok: false,
      errorType: "DUPLICATE_ACTIONS",
      severity: "LOW",
      whatWentWrong: `Duplicate action detected for idempotency key "${params.idempotencyKey}" in scope "${params.scope}".`,
      whyBlocked:
        "Idempotency control prevents accidental double registrations, duplicate transfers, and redundant Sethu writes.",
      howToResolve:
        "Use the original operation result or supply a new idempotency key for a genuinely distinct action.",
      context: { idempotencyKey: params.idempotencyKey, scope: params.scope },
    };
  }
  return {
    ok: false,
    errorType: "DUPLICATE_ACTIONS",
    severity: "MEDIUM",
    whatWentWrong: `Idempotency key "${params.idempotencyKey}" was reused with conflicting payload parameters.`,
    whyBlocked:
      "Reusing an idempotency key with different data risks silent mis-execution.",
    howToResolve: "Generate a fresh idempotency key for the new request.",
    context: { idempotencyKey: params.idempotencyKey, scope: params.scope },
  };
}

// ERROR 10 — LINEAGE INCONSISTENCY
export function evaluateLineageConsistency(params: {
  parentStage: LifecycleStage;
  parentSealIntact: boolean;
  hasOpenCriticalIncidents: boolean;
  aliquotCount: number;
}): RuleCheckResult {
  if (params.aliquotCount < 1) {
    return {
      ok: false,
      errorType: "LINEAGE_INCONSISTENCY",
      severity: "MEDIUM",
      whatWentWrong: "At least one child aliquot definition is required to split a sample.",
      whyBlocked: "Empty aliquot splits cannot preserve parent-child lineage.",
      howToResolve: "Provide one or more valid child aliquot definitions.",
    };
  }
  if (!params.parentSealIntact || params.hasOpenCriticalIncidents) {
    return {
      ok: false,
      errorType: "LINEAGE_INCONSISTENCY",
      severity: "CRITICAL",
      whatWentWrong:
        "Cannot divide a parent sample into aliquots while seal integrity is compromised or critical incidents remain open.",
      whyBlocked:
        "Splitting a compromised parent specimen would propagate invalid material into child aliquots.",
      howToResolve:
        "Resolve all open critical incidents on the parent sample before creating child aliquots.",
      context: {
        parentStage: params.parentStage,
        parentSealIntact: params.parentSealIntact,
        hasOpenCriticalIncidents: params.hasOpenCriticalIncidents,
      },
    };
  }
  const splittableStages: LifecycleStage[] = [
    "RECEIVED",
    "VERIFIED",
    "PROCESSING",
    "COLLECTED",
  ];
  if (!splittableStages.includes(params.parentStage)) {
    return {
      ok: false,
      errorType: "LINEAGE_INCONSISTENCY",
      severity: "HIGH",
      whatWentWrong: `Parent sample in stage ${params.parentStage} cannot be split into aliquots.`,
      whyBlocked:
        "Aliquots may only be created during verified collection/reception/processing stages.",
      howToResolve:
        "Ensure the parent sample is in RECEIVED, VERIFIED, PROCESSING, or COLLECTED stage before splitting.",
      context: { parentStage: params.parentStage },
    };
  }
  return { ok: true };
}
