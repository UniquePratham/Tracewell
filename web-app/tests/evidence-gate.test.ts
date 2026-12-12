import { describe, expect, it } from "vitest";
import { evaluateMissingEvidence } from "@/lib/errors/rules";
import { NEXT_STAGE } from "@/lib/custody/lifecycle";

/**
 * The evidence gate is the rule that blocked AUDIT-DEMO-20261204-A from
 * COLLECTED to SEALED. These tests pin the rule itself and the next-stage map
 * the UI uses to state the requirement before the operator tries.
 */
describe("Lifecycle evidence gate", () => {
  it("blocks SEALED when SEAL_EVIDENCE and PHOTOGRAPH are both missing", () => {
    const result = evaluateMissingEvidence({
      targetStage: "SEALED",
      requiredEvidenceTypes: ["SEAL_EVIDENCE", "PHOTOGRAPH"],
      presentEvidenceTypes: [],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorType).toBe("MISSING_EVIDENCE");
      expect(result.context?.missingEvidenceTypes).toEqual([
        "SEAL_EVIDENCE",
        "PHOTOGRAPH",
      ]);
      // The message must name what to upload, not just that something is missing.
      expect(result.whatWentWrong).toContain("SEAL_EVIDENCE");
      expect(result.whatWentWrong).toContain("PHOTOGRAPH");
      expect(result.howToResolve).toContain("SEAL_EVIDENCE");
    }
  });

  it("still blocks when only one of the two required types is present", () => {
    const result = evaluateMissingEvidence({
      targetStage: "SEALED",
      requiredEvidenceTypes: ["SEAL_EVIDENCE", "PHOTOGRAPH"],
      presentEvidenceTypes: ["SEAL_EVIDENCE"],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.context?.missingEvidenceTypes).toEqual(["PHOTOGRAPH"]);
    }
  });

  it("passes once every required type is present", () => {
    const result = evaluateMissingEvidence({
      targetStage: "SEALED",
      requiredEvidenceTypes: ["SEAL_EVIDENCE", "PHOTOGRAPH"],
      presentEvidenceTypes: ["SEAL_EVIDENCE", "PHOTOGRAPH", "DOCUMENT"],
    });
    expect(result.ok).toBe(true);
  });

  it("passes when the stage has no mandatory evidence", () => {
    expect(
      evaluateMissingEvidence({
        targetStage: "COLLECTED",
        requiredEvidenceTypes: [],
        presentEvidenceTypes: [],
      }).ok
    ).toBe(true);
  });

  it("maps COLLECTED to SEALED so the UI can name the gate before the attempt", () => {
    expect(NEXT_STAGE.COLLECTED).toBe("SEALED");
    expect(NEXT_STAGE.REGISTERED).toBe("COLLECTED");
    expect(NEXT_STAGE.RESULT_PUBLISHED).toBe("ARCHIVED");
    expect(NEXT_STAGE.ARCHIVED).toBeUndefined();
  });
});
