import { describe, expect, it } from "vitest";
import {
  evaluateBrokenSeal,
  evaluateDuplicateAction,
  evaluateDuplicateRegistration,
  evaluateInvalidLifecycleTransition,
  evaluateLineageConsistency,
  evaluateMissingAcknowledgement,
  evaluateMissingEvidence,
  evaluateSampleIdMismatch,
  evaluateStorageConditions,
  evaluateUnauthorisedOrganisation,
} from "@/lib/errors/rules";

describe("Accidental Error Prevention Engine (All 10 Rules)", () => {
  it("Error 1: blocks sample ID mismatch (TW-001 expected vs TW-002 scanned)", () => {
    expect(evaluateSampleIdMismatch("TW-001", "tw-001").ok).toBe(true);
    const fail = evaluateSampleIdMismatch("TW-001", "TW-002");
    expect(fail.ok).toBe(false);
    if (!fail.ok) {
      expect(fail.errorType).toBe("SAMPLE_ID_MISMATCH");
      expect(fail.severity).toBe("CRITICAL");
    }
  });

  it("Error 2: detects duplicate registration without auto-merging", () => {
    expect(evaluateDuplicateRegistration([]).ok).toBe(true);
    const fail = evaluateDuplicateRegistration([
      { sampleCode: "TW-001", matchedOn: "sealId" },
    ]);
    expect(fail.ok).toBe(false);
    if (!fail.ok) {
      expect(fail.errorType).toBe("DUPLICATE_REGISTRATION");
      expect(fail.whyBlocked).toContain("never auto-merges");
    }
  });

  it("Error 3: blocks processing when handover acknowledgement is pending", () => {
    expect(evaluateMissingAcknowledgement([]).ok).toBe(true);
    const fail = evaluateMissingAcknowledgement([
      { transferRef: "TRF-001", status: "PENDING" },
    ]);
    expect(fail.ok).toBe(false);
    if (!fail.ok) expect(fail.errorType).toBe("MISSING_ACKNOWLEDGEMENT");
  });

  it("Error 4: flags broken seal and seal ID mismatches", () => {
    expect(
      evaluateBrokenSeal({
        expectedSealId: "SEAL-100",
        observedSealId: "SEAL-100",
        sealIntact: true,
      }).ok
    ).toBe(true);

    const broken = evaluateBrokenSeal({
      expectedSealId: "SEAL-100",
      observedSealId: "SEAL-100",
      sealIntact: false,
    });
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.errorType).toBe("BROKEN_SEAL");

    const mismatch = evaluateBrokenSeal({
      expectedSealId: "SEAL-100",
      observedSealId: "SEAL-999",
      sealIntact: true,
    });
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.errorType).toBe("BROKEN_SEAL");
  });

  it("Error 5: blocks invalid lifecycle transitions skipping mandatory stages", () => {
    expect(evaluateInvalidLifecycleTransition("SEALED", "DISPATCHED").ok).toBe(
      true
    );
    const fail = evaluateInvalidLifecycleTransition("COLLECTED", "TESTED");
    expect(fail.ok).toBe(false);
    if (!fail.ok) expect(fail.errorType).toBe("INVALID_LIFECYCLE_TRANSITION");
  });

  it("Error 6: detects unsuitable storage conditions and labels simulated telemetry", () => {
    expect(
      evaluateStorageConditions({
        temperatureC: 4.5,
        minTempC: 2,
        maxTempC: 8,
        isSimulated: true,
      }).ok
    ).toBe(true);

    const fail = evaluateStorageConditions({
      temperatureC: 16.2,
      minTempC: 2,
      maxTempC: 8,
      isSimulated: true,
    });
    expect(fail.ok).toBe(false);
    if (!fail.ok) {
      expect(fail.errorType).toBe("UNSUITABLE_STORAGE_CONDITIONS");
      expect(fail.whatWentWrong).toContain("[SIMULATED TELEMETRY]");
    }
  });

  it("Error 7: rejects unauthorised or disallowed organisation types", () => {
    expect(
      evaluateUnauthorisedOrganisation({
        orgId: "org-lab-b",
        orgCode: "LAB-B",
        orgType: "LABORATORY",
        isActive: true,
        isAuthorised: true,
        allowedOrgTypes: ["LABORATORY", "TESTING"],
      }).ok
    ).toBe(true);

    const unauth = evaluateUnauthorisedOrganisation({
      orgId: "org-x",
      orgCode: "UNAUTH-LAB-X",
      orgType: "LABORATORY",
      isActive: true,
      isAuthorised: false,
    });
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) expect(unauth.errorType).toBe("UNAUTHORISED_ORGANISATION");
  });

  it("Error 8: blocks milestones missing mandatory supporting evidence", () => {
    expect(
      evaluateMissingEvidence({
        targetStage: "TESTED",
        requiredEvidenceTypes: ["CALIBRATION_RECORD", "TEST_REPORT"],
        presentEvidenceTypes: ["SEAL_EVIDENCE", "CALIBRATION_RECORD", "TEST_REPORT"],
      }).ok
    ).toBe(true);

    const fail = evaluateMissingEvidence({
      targetStage: "TESTED",
      requiredEvidenceTypes: ["CALIBRATION_RECORD", "TEST_REPORT"],
      presentEvidenceTypes: ["TEST_REPORT"],
    });
    expect(fail.ok).toBe(false);
    if (!fail.ok) {
      expect(fail.errorType).toBe("MISSING_EVIDENCE");
      expect(fail.whatWentWrong).toContain("CALIBRATION_RECORD");
    }
  });

  it("Error 9: blocks duplicate actions via idempotency controls", () => {
    expect(
      evaluateDuplicateAction({
        idempotencyKey: "idem-1",
        scope: "transfer:create",
        existingRequestHash: null,
        incomingRequestHash: "abc",
      }).ok
    ).toBe(true);

    const dup = evaluateDuplicateAction({
      idempotencyKey: "idem-1",
      scope: "transfer:create",
      existingRequestHash: "abc",
      incomingRequestHash: "abc",
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.errorType).toBe("DUPLICATE_ACTIONS");
  });

  it("Error 10: prevents inconsistent parent-child lineage splits", () => {
    expect(
      evaluateLineageConsistency({
        parentStage: "PROCESSING",
        parentSealIntact: true,
        hasOpenCriticalIncidents: false,
        aliquotCount: 3,
      }).ok
    ).toBe(true);

    const compromised = evaluateLineageConsistency({
      parentStage: "PROCESSING",
      parentSealIntact: false,
      hasOpenCriticalIncidents: true,
      aliquotCount: 2,
    });
    expect(compromised.ok).toBe(false);
    if (!compromised.ok) {
      expect(compromised.errorType).toBe("LINEAGE_INCONSISTENCY");
    }
  });
});
