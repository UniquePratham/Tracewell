import { describe, expect, it } from "vitest";
import {
  computeEventHash,
  GENESIS_EVENT_HASH,
  verifyEventHashChain,
  type VerifiableEventRecord,
} from "@/lib/custody/events";
import {
  isValidLifecycleTransition,
  LIFECYCLE_STAGES,
} from "@/lib/custody/lifecycle";

function buildEvent(
  seq: number,
  prevHash: string,
  eventType: string,
  correctsEventId: string | null = null,
  payloadJson: Record<string, unknown> = {}
): VerifiableEventRecord {
  const base = {
    sequenceNumber: seq,
    sampleId: "sample-tw-001",
    eventType,
    lifecycleStage: "REGISTERED" as const,
    actorUserId: "user-1",
    previousCustodianId: null,
    newCustodianId: "user-1",
    fromOrgId: "org-hosp-a",
    toOrgId: "org-hosp-a",
    timestamp: new Date(Date.UTC(2026, 11, 3, 10, seq, 0)),
    location: "Hospital A Ward 2",
    evidenceIds: ["ev-1"],
    previousEventHash: prevHash,
    correctsEventId,
    payloadJson,
  };
  return {
    ...base,
    currentEventHash: computeEventHash({
      ...base,
      timestamp: base.timestamp.toISOString(),
    }),
  };
}

describe("Append-Only Custody Hash Chain & Lifecycle", () => {
  it("enforces sequential 11-stage lifecycle transitions", () => {
    expect(LIFECYCLE_STAGES).toHaveLength(11);
    expect(isValidLifecycleTransition("REGISTERED", "COLLECTED")).toBe(true);
    expect(isValidLifecycleTransition("REGISTERED", "SEALED")).toBe(false);
    expect(isValidLifecycleTransition("DISPATCHED", "TESTED")).toBe(false);
    expect(isValidLifecycleTransition("ARCHIVED", "COLLECTED")).toBe(false);
  });

  it("verifies valid multi-event hash chain including correction events", () => {
    const e1 = buildEvent(1, GENESIS_EVENT_HASH, "REGISTERED");
    const e2 = buildEvent(2, e1.currentEventHash, "COLLECTED");
    const e3 = buildEvent(3, e2.currentEventHash, "CORRECTION", "evt-1", {
      reason: "Typo in collection ward note",
    });

    const result = verifyEventHashChain([e1, e2, e3]);
    expect(result.valid).toBe(true);
    expect(result.checkedCount).toBe(3);
  });

  it("detects tampering when a historical event payload is silently edited", () => {
    const e1 = buildEvent(1, GENESIS_EVENT_HASH, "REGISTERED");
    const e2 = buildEvent(2, e1.currentEventHash, "COLLECTED");
    const tampered = { ...e1, location: "Modified Ward" };

    const result = verifyEventHashChain([tampered, e2]);
    expect(result.valid).toBe(false);
    expect(result.brokenAtSequence).toBe(1);
  });

  it("detects sequence gaps or broken previous hash linkage", () => {
    const e1 = buildEvent(1, GENESIS_EVENT_HASH, "REGISTERED");
    const e3 = buildEvent(3, e1.currentEventHash, "SEALED");

    const gapResult = verifyEventHashChain([e1, e3]);
    expect(gapResult.valid).toBe(false);
    expect(gapResult.brokenAtSequence).toBe(3);

    const e2WrongPrev = buildEvent(2, "f".repeat(64), "COLLECTED");
    const linkResult = verifyEventHashChain([e1, e2WrongPrev]);
    expect(linkResult.valid).toBe(false);
    expect(linkResult.brokenAtSequence).toBe(2);
  });
});
