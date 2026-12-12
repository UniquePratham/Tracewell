import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const mockTx = {
  errorIncident: { update: vi.fn(async () => ({ id: "inc-1" })) },
  sample: { update: vi.fn() },
};
const mockPrisma = {
  errorIncident: { findUnique: vi.fn() },
  $transaction: vi.fn(async (fn: (tx: typeof mockTx) => unknown) => fn(mockTx)),
};
const mockUser = vi.fn();

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/audit", () => ({ recordAuditLog: vi.fn() }));
vi.mock("@/lib/custody/events", () => ({ appendSampleEvent: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  requireApiPermission: async () => {
    const user = mockUser();
    return user
      ? { user }
      : { errorResponse: NextResponse.json({}, { status: 401 }) };
  },
}));

const { POST } = await import("@/app/api/incidents/[id]/resolve/route");

function call(body: Record<string, unknown>) {
  return POST(
    new NextRequest("http://localhost/api/incidents/inc-1/resolve", {
      method: "POST",
      body: JSON.stringify({ resolutionNotes: "checked container", resolutionStatus: "RESOLVED", ...body }),
    }),
    { params: Promise.resolve({ id: "inc-1" }) }
  );
}

const sample = {
  id: "s1",
  collectionOrgId: "org-a",
  currentOrgId: "org-a",
  currentStage: "IN_TRANSIT",
  transfers: [],
};

describe("Incident resolution authorisation", () => {
  beforeEach(() => vi.clearAllMocks());

  it("blocks another organisation when the incident has no organisation but a sample", async () => {
    mockUser.mockReturnValue({ userId: "u", role: "LAB_TECHNICIAN", organisationId: "org-x" });
    mockPrisma.errorIncident.findUnique.mockResolvedValue({
      id: "inc-1", organisationId: null, errorType: "BROKEN_SEAL", sampleId: "s1", sample,
    });
    const res = await call({});
    expect(res.status).toBe(403);
    expect(mockTx.errorIncident.update).not.toHaveBeenCalled();
  });

  it("blocks a non-admin from restoring a broken seal", async () => {
    mockUser.mockReturnValue({ userId: "u", role: "COLLECTION_OFFICER", organisationId: "org-a" });
    mockPrisma.errorIncident.findUnique.mockResolvedValue({
      id: "inc-1", organisationId: "org-a", errorType: "BROKEN_SEAL", sampleId: "s1", sample,
    });
    const res = await call({ restoreSealIntact: true });
    expect(res.status).toBe(403);
    expect(mockTx.sample.update).not.toHaveBeenCalled();
  });

  it("lets the handling organisation resolve without touching the seal", async () => {
    mockUser.mockReturnValue({ userId: "u", role: "COLLECTION_OFFICER", organisationId: "org-a" });
    mockPrisma.errorIncident.findUnique.mockResolvedValue({
      id: "inc-1", organisationId: "org-a", errorType: "BROKEN_SEAL", sampleId: "s1", sample,
    });
    const res = await call({});
    expect(res.status).toBe(200);
    expect(mockTx.sample.update).not.toHaveBeenCalled();
  });

  it("lets a platform admin restore the seal on a BROKEN_SEAL incident", async () => {
    mockUser.mockReturnValue({ userId: "a", role: "PLATFORM_ADMIN", organisationId: "admin" });
    mockPrisma.errorIncident.findUnique.mockResolvedValue({
      id: "inc-1", organisationId: "org-a", errorType: "BROKEN_SEAL", sampleId: "s1", sample,
    });
    const res = await call({ restoreSealIntact: true });
    expect(res.status).toBe(200);
    expect(mockTx.sample.update).toHaveBeenCalled();
  });
});
