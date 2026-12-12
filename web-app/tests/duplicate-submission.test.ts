import { describe, expect, it } from "vitest";
import { evaluateDuplicateAction } from "@/lib/errors/rules";

/**
 * The duplicate temperature alert came from two identical submissions each
 * creating its own incident. The idempotency rule is what the sensors route now
 * consults before writing; these tests pin its three outcomes.
 */
describe("Duplicate submission idempotency", () => {
  const payload = {
    sampleId: "sample_1",
    temperatureC: 25,
    isSimulated: true,
  };

  it("allows the first submission when no record exists", () => {
    const result = evaluateDuplicateAction({
      idempotencyKey: "key-1",
      scope: "sensor:record",
      existingRequestHash: null,
      incomingRequestHash: "hash-a",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects an identical repeat so a double-click cannot create a second incident", () => {
    const result = evaluateDuplicateAction({
      idempotencyKey: "key-1",
      scope: "sensor:record",
      existingRequestHash: "hash-a",
      incomingRequestHash: "hash-a",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorType).toBe("DUPLICATE_ACTIONS");
      expect(result.severity).toBe("LOW");
    }
  });

  it("rejects a reused key carrying different data as a conflict", () => {
    const result = evaluateDuplicateAction({
      idempotencyKey: "key-1",
      scope: "sensor:record",
      existingRequestHash: "hash-a",
      incomingRequestHash: "hash-b",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errorType).toBe("DUPLICATE_ACTIONS");
      expect(result.severity).toBe("MEDIUM");
      expect(result.whatWentWrong).toContain("conflicting");
    }
  });

  it("treats the same reading submitted under a fresh key as a new reading", () => {
    // A genuinely new reading gets a new key, so it is not suppressed.
    const result = evaluateDuplicateAction({
      idempotencyKey: "key-2",
      scope: "sensor:record",
      existingRequestHash: null,
      incomingRequestHash: "hash-a",
    });
    expect(result.ok).toBe(true);
    expect(payload.temperatureC).toBe(25);
  });
});
