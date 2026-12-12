import { describe, expect, it } from "vitest";
import {
  buildSampleQrPayload,
  buildTransferQrPayload,
  extractOpaqueTokenFromScan,
  generateQrDataUrl,
} from "@/lib/samples/qr";
import { DEFAULT_SAMPLE_TYPES } from "../prisma/seed-config";

describe("Universal Sample Identity & Opaque QR Service", () => {
  it("supports all 5 required sample categories via one configurable registry", () => {
    const categories = new Set(DEFAULT_SAMPLE_TYPES.map((t) => t.category));
    expect(categories).toEqual(
      new Set([
        "HEALTHCARE",
        "ENVIRONMENTAL",
        "FOOD_SAFETY",
        "PHARMACEUTICALS",
        "FORENSICS",
      ])
    );
  });

  it("generates opaque QR payloads and extracts sample/transfer tokens without exposing PII", async () => {
    const sampleUrl = buildSampleQrPayload("twq_opaque123");
    expect(sampleUrl).toContain("/verify?token=twq_opaque123");
    expect(sampleUrl).not.toContain("patient");

    const extractedSample = extractOpaqueTokenFromScan(sampleUrl);
    expect(extractedSample).toEqual({ kind: "SAMPLE", token: "twq_opaque123" });

    const transferPayload = buildTransferQrPayload("twt_transfer456");
    expect(extractOpaqueTokenFromScan(transferPayload)).toEqual({
      kind: "TRANSFER",
      token: "twt_transfer456",
    });

    const dataUrl = await generateQrDataUrl(sampleUrl);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });
});
