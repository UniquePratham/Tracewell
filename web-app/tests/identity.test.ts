import { describe, it, expect } from "vitest";
import { canApproveFor, hashServiceId, isApprover, maskServiceId, SERVICE_ID_PATTERN } from "@/lib/identity";

const approver = (o: Partial<Parameters<typeof canApproveFor>[0]>) => ({
  userId: "u-approver",
  role: "LAB_RECEPTION_OFFICER" as const,
  organisationId: "org-lab",
  canApproveMembers: true,
  ...o,
});

describe("service ID verification rules", () => {
  it("lets an approver decide only for their own organisation", () => {
    expect(canApproveFor(approver({}), { id: "u1", organisationId: "org-lab" })).toBe(true);
    expect(canApproveFor(approver({}), { id: "u1", organisationId: "org-hospital" })).toBe(false);
  });
  it("does not let a member without the approver flag decide", () => {
    expect(canApproveFor(approver({ canApproveMembers: null }), { id: "u1", organisationId: "org-lab" })).toBe(false);
  });
  it("lets the platform administrator decide for any organisation, as a fallback", () => {
    expect(canApproveFor(approver({ role: "PLATFORM_ADMIN", canApproveMembers: null, organisationId: "org-admin" }), { id: "u1", organisationId: "org-lab" })).toBe(true);
  });
  it("never lets anyone approve themselves", () => {
    expect(canApproveFor(approver({ role: "PLATFORM_ADMIN" }), { id: "u-approver", organisationId: "org-lab" })).toBe(false);
  });
  it("scopes the lookup hash to the organisation and ignores case and spaces", () => {
    expect(hashServiceId("a", " ha-1234 ")).toBe(hashServiceId("a", "HA-1234"));
    expect(hashServiceId("a", "HA-1234")).not.toBe(hashServiceId("b", "HA-1234"));
  });
  it("masks all but the last four characters", () => {
    expect(maskServiceId("HA-EMP-20417")).toBe("••••••••0417");
    expect(maskServiceId(null)).toBeNull();
  });
  it("accepts staff numbers and rejects junk", () => {
    expect(SERVICE_ID_PATTERN.test("HA-EMP-20417")).toBe(true);
    expect(SERVICE_ID_PATTERN.test("ab")).toBe(false);
    expect(SERVICE_ID_PATTERN.test("<script>")).toBe(false);
  });
  it("knows who sees the approvals panel", () => {
    expect(isApprover({ role: "LAB_TECHNICIAN", canApproveMembers: null })).toBe(false);
    expect(isApprover({ role: "LAB_TECHNICIAN", canApproveMembers: true })).toBe(true);
    expect(isApprover({ role: "PLATFORM_ADMIN", canApproveMembers: null })).toBe(true);
  });
});
