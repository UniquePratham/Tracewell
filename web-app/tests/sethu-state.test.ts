import { describe, expect, it } from "vitest";
import {
  assetPhase,
  credentialPhase,
  outboxPhaseView,
  sethuPhaseView,
} from "@/lib/sethu/state";

describe("Sethu phase vocabulary", () => {
  it("never reports a queued local asset as confirmed", () => {
    expect(assetPhase("QUEUED")).toBe("QUEUED");
    expect(assetPhase("SUBMITTED")).toBe("SUBMITTED");
    expect(assetPhase("REGISTERED")).toBe("CONFIRMED");
    expect(assetPhase("TRANSFERRED")).toBe("CONFIRMED");
    expect(assetPhase("FAILED")).toBe("FAILED");
    expect(assetPhase(null)).toBe("NOT_STARTED");
  });

  it("labels queued work as local-only, not ledger state", () => {
    const queued = sethuPhaseView("QUEUED");
    expect(queued.label).toBe("Queued locally");
    expect(queued.detail).toMatch(/not yet sent/i);
    expect(queued.tone).toBe("warning");

    const confirmed = sethuPhaseView("CONFIRMED");
    expect(confirmed.tone).toBe("success");
    expect(confirmed.detail).toMatch(/ledger/i);
  });

  it("requires a Sethu credential id before calling a credential confirmed", () => {
    expect(credentialPhase("ACTIVE", "cred_123")).toBe("CONFIRMED");
    // An ACTIVE row with no Sethu id is a local record, not a ledger credential.
    expect(credentialPhase("ACTIVE", null)).toBe("SUBMITTED");
    expect(credentialPhase("QUEUED", null)).toBe("QUEUED");
    expect(credentialPhase("FAILED", null)).toBe("FAILED");
    expect(credentialPhase(null, null)).toBe("NOT_STARTED");
  });

  it("surfaces retry detail for failed outbox jobs and none for completed ones", () => {
    const failed = outboxPhaseView({
      status: "DEAD_LETTER",
      attempts: 8,
      maxAttempts: 8,
      lastError: "Sethu rejected the schema",
      lastHttpStatus: 422,
    });
    expect(failed.phase).toBe("FAILED");
    expect(failed.retryHint).toContain("HTTP 422");
    expect(failed.retryHint).toContain("8/8 attempts");
    expect(failed.retryHint).toContain("Sethu rejected the schema");

    const done = outboxPhaseView({
      status: "COMPLETED",
      attempts: 1,
      maxAttempts: 8,
      lastError: null,
      lastHttpStatus: null,
    });
    expect(done.phase).toBe("CONFIRMED");
    expect(done.retryHint).toBeNull();
  });
});
