import { describe, expect, it, vi, beforeEach } from "vitest";
import { hashCanonicalJsonSethu } from "@/lib/crypto";

const mockClient = {
  createPresentation: vi.fn(),
  verifyCredential: vi.fn(),
  getAsset: vi.fn(),
  getAssetHistory: vi.fn(),
  getAssetProofBundle: vi.fn(),
};

const mockPrisma = {
  credential: {
    findFirst: vi.fn(),
  },
  verificationReport: {
    create: vi.fn(),
  },
};

vi.mock("@/lib/sethu/client", () => ({
  getSethuClient: () => mockClient,
  SethuApiError: class extends Error {
    constructor(public status: number, public code: string, message: string) {
      super(message);
    }
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

describe("Sethu Asset & Credential Verification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("produces 0x + 64 lowercase hex hashes free of PII for Sethu assets", () => {
    const hash = hashCanonicalJsonSethu({
      sampleCode: "TW-001",
      category: "HEALTHCARE",
      collectionOrgCode: "HOSP-A",
    });
    expect(hash).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("issues fresh single-use nonces per verification and records historical report", async () => {
    const { verifyCredentialWithFreshNonce } = await import(
      "@/lib/sethu/credentials"
    );

    mockPrisma.credential.findFirst.mockResolvedValue({
      id: "cred-1",
      sethuCredentialId: "urn:uuid:1111",
      sampleId: "sample-1",
      holderDid: "did:sethu:holder1",
      signedJwt: "eyJ...",
    });
    mockClient.createPresentation.mockResolvedValue({
      format: "vc+sd-jwt",
      presentation: "pres-jwt-1",
    });
    mockClient.verifyCredential.mockResolvedValue({
      valid: true,
      revealed_claims: { milestone_type: "TEST_COMPLETION" },
      checks: { signature: true, revocation_status: true },
    });
    mockPrisma.verificationReport.create.mockImplementation(async ({ data }) => ({
      id: "rep-1",
      ...data,
    }));

    const r1 = await verifyCredentialWithFreshNonce({
      credentialId: "cred-1",
      disclose: ["milestone_type"],
      audience: "verifier.tracewell",
    });
    const r2 = await verifyCredentialWithFreshNonce({
      credentialId: "cred-1",
      disclose: ["milestone_type"],
      audience: "verifier.tracewell",
    });

    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    if (r1.ok && r2.ok) {
      expect(r1.report.nonce).not.toBe(r2.report.nonce);
      expect(r1.report.valid).toBe(true);
      expect(r1.report.verificationSource).toBe("SETHU_LIVE");
    }
  });
});
