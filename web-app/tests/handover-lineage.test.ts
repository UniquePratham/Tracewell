import { describe, expect, it, vi, beforeEach } from "vitest";

const mockTx = {
  sample: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  sampleLineage: {
    create: vi.fn(),
  },
  sampleEvent: {
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  custodyTransfer: {
    create: vi.fn(),
    update: vi.fn(),
  },
  transferAcknowledgement: {
    create: vi.fn(),
  },
  errorIncident: {
    create: vi.fn(),
  },
  outboxJob: {
    upsert: vi.fn(),
  },
  $queryRaw: vi.fn(),
};

const mockPrisma = {
  ...mockTx,
  organisation: { findUnique: vi.fn() },
  custodyTransfer: {
    ...mockTx.custodyTransfer,
    findFirst: vi.fn(),
  },
  $transaction: vi.fn(async (fn: (tx: typeof mockTx) => Promise<unknown>) =>
    fn(mockTx)
  ),
};

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

vi.mock("@/lib/audit", () => ({
  recordAuditLog: vi.fn(),
}));

describe("Two-Party Handover & Sample Lineage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTx.sampleEvent.findFirst.mockResolvedValue(null);
    mockTx.sampleEvent.create.mockImplementation(async ({ data }) => ({
      id: "evt-1",
      ...data,
    }));
  });

  it("blocks receiver acceptance on TW-001 vs TW-002 mismatch and leaves custody unchanged", async () => {
    const { acknowledgeCustodyTransfer } = await import(
      "@/lib/custody/handover"
    );

    mockPrisma.custodyTransfer.findFirst.mockResolvedValue({
      id: "trf-1",
      transferRef: "TRF-001",
      sampleId: "sample-tw-001",
      fromOrgId: "org-hosp-a",
      toOrgId: "org-lab-b",
      expectedSampleCode: "TW-001",
      expectedSealId: "SEAL-001",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 3600_000),
      sample: {
        id: "sample-tw-001",
        currentStage: "IN_TRANSIT",
        currentCustodianId: "user-courier",
        sethuAsset: null,
      },
      toOrg: { id: "org-lab-b", code: "LAB-B", name: "Lab B", dids: [] },
      fromOrg: { id: "org-hosp-a", code: "HOSP-A", name: "Hospital A", dids: [] },
    });
    mockTx.errorIncident.create.mockResolvedValue({
      id: "inc-mismatch",
      errorType: "SAMPLE_ID_MISMATCH",
    });

    const res = await acknowledgeCustodyTransfer({
      transferId: "trf-1",
      actorUserId: "user-lab",
      actorOrgId: "org-lab-b",
      partyRole: "RECEIVER",
      decision: "ACCEPTED",
      scannedSampleCode: "TW-002",
      scannedSealId: "SEAL-001",
      sealIntact: true,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(422);
      expect(res.incident?.errorType).toBe("SAMPLE_ID_MISMATCH");
    }
    expect(mockTx.custodyTransfer.update).not.toHaveBeenCalled();
    expect(mockTx.sample.update).not.toHaveBeenCalled();
  });

  it("blocks acceptance when actor organisation does not match designated receiving organisation", async () => {
    const { acknowledgeCustodyTransfer } = await import(
      "@/lib/custody/handover"
    );

    mockPrisma.custodyTransfer.findFirst.mockResolvedValue({
      id: "trf-2",
      transferRef: "TRF-002",
      sampleId: "sample-tw-001",
      fromOrgId: "org-hosp-a",
      toOrgId: "org-lab-b",
      expectedSampleCode: "TW-001",
      expectedSealId: "SEAL-001",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 3600_000),
      sample: {
        id: "sample-tw-001",
        currentStage: "IN_TRANSIT",
        currentCustodianId: "user-courier",
        sethuAsset: null,
      },
      toOrg: { id: "org-lab-b", code: "LAB-B", name: "Lab B", dids: [] },
      fromOrg: { id: "org-hosp-a", code: "HOSP-A", name: "Hospital A", dids: [] },
    });
    mockTx.errorIncident.create.mockResolvedValue({
      id: "inc-org",
      errorType: "UNAUTHORISED_ORGANISATION",
    });

    const res = await acknowledgeCustodyTransfer({
      transferId: "trf-2",
      actorUserId: "user-other",
      actorOrgId: "org-unauth-x",
      partyRole: "RECEIVER",
      decision: "ACCEPTED",
      scannedSampleCode: "TW-001",
      scannedSealId: "SEAL-001",
      sealIntact: true,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
      expect(res.incident?.errorType).toBe("UNAUTHORISED_ORGANISATION");
    }
  });

  it("splits a verified parent sample into independent child aliquots", async () => {
    const { splitSampleIntoAliquots } = await import("@/lib/samples/lineage");

    mockPrisma.sample.findFirst.mockResolvedValue({
      id: "sample-tw-001",
      sampleCode: "TW-001",
      sampleTypeId: "st-blood",
      category: "HEALTHCARE",
      collectionOrgId: "org-hosp-a",
      collectedAt: new Date(),
      collectionLocation: "Ward 2",
      collectorUserId: "user-col",
      currentStage: "VERIFIED",
      sealId: "SEAL-001",
      sealIntact: true,
      incidents: [],
      childLineageEdges: [],
    });

    let childCounter = 0;
    mockTx.sample.create.mockImplementation(async ({ data }) => {
      childCounter += 1;
      return { id: `child-${childCounter}`, ...data };
    });
    mockTx.sampleLineage.create.mockImplementation(async ({ data }) => ({
      id: `edge-${data.childSampleId}`,
      ...data,
    }));

    const res = await splitSampleIntoAliquots({
      parentSampleId: "sample-tw-001",
      actorUserId: "user-tech",
      actorOrgId: "org-test-dept",
      aliquots: [
        { aliquotLabel: "Aliquot A: CBC", purpose: "Complete Blood Count" },
        { aliquotLabel: "Aliquot B: Biochemistry", purpose: "Liver/Renal Panel" },
        { aliquotLabel: "Aliquot C: DNA", purpose: "Genomic Extraction" },
      ],
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.children).toHaveLength(3);
      expect(res.children[0].child.sampleCode).toBe("TW-001-A");
      expect(res.children[1].child.sampleCode).toBe("TW-001-B");
      expect(res.children[2].child.sampleCode).toBe("TW-001-C");
    }
  });
});
