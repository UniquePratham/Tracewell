import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockPrisma = {
  sample: { findFirst: vi.fn() },
  custodyTransfer: { findFirst: vi.fn() },
};
const mockSession = vi.fn();

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => ({ getSessionUser: () => mockSession() }));

const { GET } = await import("@/app/api/qr/resolve/route");

function req(code: string) {
  return new NextRequest(
    `http://localhost/api/qr/resolve?code=${encodeURIComponent(code)}`
  );
}

describe("QR resolve public surface", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.sample.findFirst.mockResolvedValue({
      id: "s1",
      sampleCode: "TW-001",
      qrToken: "twq_secret",
      category: "HEALTHCARE",
      currentStage: "REGISTERED",
      verificationStatus: "PENDING",
      sealIntact: true,
      currentOrg: null,
    });
  });

  it("refuses a guessable sample code from a signed-out caller", async () => {
    mockSession.mockResolvedValue(null);
    const res = await GET(req("TW-001"));
    expect(res.status).toBe(403);
    expect(mockPrisma.sample.findFirst).not.toHaveBeenCalled();
  });

  it("refuses a guessable transfer reference from a signed-out caller", async () => {
    mockSession.mockResolvedValue(null);
    const res = await GET(req("TRF-0001"));
    expect(res.status).toBe(403);
    expect(mockPrisma.custodyTransfer.findFirst).not.toHaveBeenCalled();
  });

  it("resolves an opaque QR token for a signed-out caller by token only", async () => {
    mockSession.mockResolvedValue(null);
    const res = await GET(req("twq_secret"));
    expect(res.status).toBe(200);
    expect(mockPrisma.sample.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { qrToken: "twq_secret" } })
    );
  });

  it("still lets a signed-in operator look up by sample code", async () => {
    mockSession.mockResolvedValue({ userId: "u1", role: "LAB_TECHNICIAN", organisationId: "o1" });
    const res = await GET(req("TW-001"));
    expect(res.status).toBe(200);
  });
});
