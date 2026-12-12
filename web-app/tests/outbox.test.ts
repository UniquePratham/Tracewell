import { describe, expect, it } from "vitest";
import {
  TRACEWELL_DISCLOSABLE_CLAIMS,
  TRACEWELL_LIFECYCLE_JSON_SCHEMA,
  TRACEWELL_LIFECYCLE_SCHEMA_ID,
} from "@/lib/sethu/schemas";
import { computeBackoffSeconds } from "@/lib/sethu/outbox";

describe("Sethu Schema & Outbox Policies", () => {
  it("defines a JSON Schema draft 2020-12 schema with top-level disclosable claims and zero PII", () => {
    expect(TRACEWELL_LIFECYCLE_SCHEMA_ID).toBe("tracewell-sample-lifecycle-v1");
    expect(TRACEWELL_LIFECYCLE_JSON_SCHEMA.$schema).toBe(
      "https://json-schema.org/draft/2020-12/schema"
    );

    const topLevelProps = Object.keys(
      TRACEWELL_LIFECYCLE_JSON_SCHEMA.properties
    );
    for (const claim of TRACEWELL_DISCLOSABLE_CLAIMS) {
      expect(topLevelProps).toContain(claim);
    }

    const forbiddenPiiFields = [
      "patient_name",
      "aadhaar",
      "phone",
      "diagnosis",
      "email",
    ];
    for (const pii of forbiddenPiiFields) {
      expect(topLevelProps).not.toContain(pii);
    }
  });

  it("computes Retry-After and exponential backoff cleanly", () => {
    expect(computeBackoffSeconds(1, 12)).toBe(12);
    const b1 = computeBackoffSeconds(1);
    const b3 = computeBackoffSeconds(3);
    expect(b1).toBeGreaterThanOrEqual(4);
    expect(b3).toBeGreaterThanOrEqual(16);
    expect(computeBackoffSeconds(10)).toBeLessThanOrEqual(303);
  });
});
