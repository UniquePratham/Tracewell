import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canAdvanceStage, incidentScopeForUser, transferScopeForUser } from "@/lib/rbac";

const ORG = "org_1";
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

describe("incident list scope", () => {
  it("is unrestricted for platform admin and independent verifier", () => {
    expect(incidentScopeForUser({ role: "PLATFORM_ADMIN", organisationId: ORG })).toBeNull();
    expect(incidentScopeForUser({ role: "INDEPENDENT_VERIFIER", organisationId: ORG })).toBeNull();
  });

  it("limits other roles to their organisation's incidents and samples", () => {
    expect(incidentScopeForUser({ role: "LAB_RECEPTION_OFFICER", organisationId: ORG })).toEqual({
      OR: [
        { organisationId: ORG },
        { sample: { currentOrgId: ORG } },
        { sample: { collectionOrgId: ORG } },
      ],
    });
  });

  it("is the one scope used by both the Incident Centre and the dashboard", () => {
    expect(read("src/app/api/incidents/route.ts")).toContain("incidentScopeForUser(auth.user)");
    const dash = read("src/app/api/dashboard/route.ts");
    expect(dash).toContain("incidentScopeForUser(auth.user)");
    expect(dash).not.toMatch(/errorIncident\.[a-zA-Z]+\(\{\s*where:\s*scope/);
  });
});

describe("transfer list scope: only tasks the person can act on", () => {
  const NOW = new Date("2026-12-05T10:00:00Z");
  const open = { status: "PENDING", expiresAt: { gt: NOW } };

  it("is unrestricted for platform admin and the independent verifier", () => {
    expect(transferScopeForUser({ role: "PLATFORM_ADMIN", organisationId: ORG }, NOW)).toBeNull();
    expect(transferScopeForUser({ role: "INDEPENDENT_VERIFIER", organisationId: ORG }, NOW)).toBeNull();
  });

  it("shows the collector (doctor) no transfer tasks, even ones their organisation sent", () => {
    const s = transferScopeForUser({ role: "COLLECTION_OFFICER", organisationId: ORG }, NOW);
    expect(s).toEqual({ id: { in: [] } });
    expect(JSON.stringify(s)).not.toContain("fromOrgId");
  });

  it("shows the lab technician no transfer tasks", () => {
    expect(transferScopeForUser({ role: "LAB_TECHNICIAN", organisationId: ORG }, NOW)).toEqual({ id: { in: [] } });
  });

  it("shows the courier only open handovers that no carrier has picked up yet", () => {
    const s = transferScopeForUser({ role: "TRANSPORT_PERSONNEL", organisationId: ORG }, NOW);
    expect(s).toEqual({
      OR: [{ ...open, acknowledgements: { none: { decision: "CARRIER_PICKUP" } } }],
    });
  });

  it("shows lab reception only handovers in transit to its own organisation", () => {
    const s = transferScopeForUser({ role: "LAB_RECEPTION_OFFICER", organisationId: ORG }, NOW);
    expect(s).toEqual({
      OR: [{ ...open, toOrgId: ORG, acknowledgements: { some: { decision: "CARRIER_PICKUP" } } }],
    });
    expect(JSON.stringify(s)).not.toContain("fromOrgId");
  });

  it("is the one scope used by both the Transfers list and the dashboard", () => {
    expect(read("src/app/api/transfers/route.ts")).toContain("transferScopeForUser(auth.user)");
    expect(read("src/app/api/dashboard/route.ts")).toContain("transferScopeForUser(auth.user)");
  });
});

describe("what the pages offer to each role", () => {
  const HOSP = "hosp", LAB = "lab", TRANS = "trans";
  const u = (role: Parameters<typeof canAdvanceStage>[0]["role"], organisationId: string) => ({ role, organisationId });

  it("does not offer the transit step to the collector", () => {
    expect(canAdvanceStage(u("COLLECTION_OFFICER", HOSP), "IN_TRANSIT", HOSP)).toBe(false);
    expect(canAdvanceStage(u("TRANSPORT_PERSONNEL", TRANS), "IN_TRANSIT", HOSP)).toBe(true);
  });

  it("offers collect, seal and dispatch only to the holding organisation", () => {
    expect(canAdvanceStage(u("COLLECTION_OFFICER", HOSP), "SEALED", HOSP)).toBe(true);
    expect(canAdvanceStage(u("COLLECTION_OFFICER", "other-hospital"), "SEALED", HOSP)).toBe(false);
  });

  it("offers receipt to reception and testing to the technician, not the other way round", () => {
    expect(canAdvanceStage(u("LAB_RECEPTION_OFFICER", LAB), "RECEIVED", HOSP)).toBe(true);
    expect(canAdvanceStage(u("LAB_TECHNICIAN", LAB), "RECEIVED", HOSP)).toBe(false);
    expect(canAdvanceStage(u("LAB_TECHNICIAN", LAB), "TESTED", LAB)).toBe(true);
    expect(canAdvanceStage(u("LAB_RECEPTION_OFFICER", LAB), "TESTED", LAB)).toBe(false);
  });

  it("offers nothing to the independent verifier", () => {
    for (const st of ["COLLECTED", "SEALED", "DISPATCHED", "IN_TRANSIT", "RECEIVED", "TESTED", "ARCHIVED"]) {
      expect(canAdvanceStage(u("INDEPENDENT_VERIFIER", LAB), st, LAB)).toBe(false);
    }
  });

  it("hides handover, upload and resolve controls a role cannot use", () => {
    const panel = read("src/components/transfers/receive-handover-panel.tsx");
    expect(panel).toMatch(/showPickup && \(/);
    expect(panel).toMatch(/showReceive && \(/);
    const sample = read("src/app/samples/[id]/page.tsx");
    expect(sample).toContain("nextStage && canAdvance &&");
    expect(sample).toContain('can("evidence:upload") && (');
    expect(read("src/app/incidents/page.tsx")).toContain("!canResolve");
  });
});

describe("one role per stage across all 11 stages", async () => {
  const { STAGE_PERMISSION, hasPermission, historyScopeForUser } = await import("@/lib/rbac");
  const OWNER: Record<string, string> = {
    COLLECTED: "COLLECTION_OFFICER",
    SEALED: "COLLECTION_OFFICER",
    DISPATCHED: "COLLECTION_OFFICER",
    IN_TRANSIT: "TRANSPORT_PERSONNEL",
    RECEIVED: "LAB_RECEPTION_OFFICER",
    VERIFIED: "LAB_RECEPTION_OFFICER",
    PROCESSING: "LAB_TECHNICIAN",
    TESTED: "LAB_TECHNICIAN",
    RESULT_PUBLISHED: "LAB_TECHNICIAN",
    ARCHIVED: "LAB_TECHNICIAN",
  };
  const OPERATORS = ["COLLECTION_OFFICER", "TRANSPORT_PERSONNEL", "LAB_RECEPTION_OFFICER", "LAB_TECHNICIAN", "INDEPENDENT_VERIFIER"] as const;

  it("covers every stage after registration", () => {
    expect(Object.keys(STAGE_PERMISSION).sort()).toEqual(Object.keys(OWNER).sort());
    expect(hasPermission("COLLECTION_OFFICER", "sample:register")).toBe(true);
  });

  it("lets exactly the owning operator role perform each stage", () => {
    for (const [stage, owner] of Object.entries(OWNER)) {
      const perm = STAGE_PERMISSION[stage as keyof typeof STAGE_PERMISSION];
      // DISPATCHED (handover) is also open to a lab sending on; every other stage has one owner.
      const holders = OPERATORS.filter((r) => hasPermission(r, perm));
      if (stage === "DISPATCHED") expect(holders).toContain(owner);
      else expect(holders, stage).toEqual([owner]);
    }
  });

  it("gives VERIFIED to lab reception, not the technician", () => {
    expect(canAdvanceStage({ role: "LAB_RECEPTION_OFFICER", organisationId: "lab" }, "VERIFIED", "lab")).toBe(true);
    expect(canAdvanceStage({ role: "LAB_TECHNICIAN", organisationId: "lab" }, "VERIFIED", "lab")).toBe(false);
  });

  it("lets only the addressed lab's reception receive", () => {
    expect(canAdvanceStage({ role: "LAB_RECEPTION_OFFICER", organisationId: "lab-b" }, "RECEIVED", "hosp", ["lab-b"])).toBe(true);
    expect(canAdvanceStage({ role: "LAB_RECEPTION_OFFICER", organisationId: "lab-c" }, "RECEIVED", "hosp", ["lab-b"])).toBe(false);
  });

  it("makes reception wait for the courier's pickup", () => {
    expect(read("src/app/api/transfers/[id]/acknowledge/route.ts")).toContain("waiting for the courier to pick it up");
  });

  it("checks role and organisation on the server, not only in the page", () => {
    const route = read("src/app/api/samples/[id]/route.ts");
    expect(route).toContain("canAdvanceStage(");
    expect(route).toContain("openReceivingOrgIds(sample.transfers)");
    expect(read("src/app/api/transfers/route.ts")).toContain("only the organisation holding this sample can send it");
    expect(read("src/app/api/tests/route.ts")).toContain("tests are recorded by the lab that holds this sample");
  });

  it("keeps History to the user's own organisation's work", () => {
    expect(historyScopeForUser({ role: "TRANSPORT_PERSONNEL", organisationId: ORG })).toEqual({
      all: false,
      transfers: { acknowledgements: { some: { actorOrgId: ORG } } },
      events: { actorUser: { organisationId: ORG } },
    });
    expect(historyScopeForUser({ role: "INDEPENDENT_VERIFIER", organisationId: ORG }).all).toBe(true);
    expect(read("src/components/transfers/history-panel.tsx")).not.toMatch(/<Button/);
  });
});
