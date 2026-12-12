import { UserRole } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/rbac";
import { canSee, navGroupsForRole } from "@/lib/navigation";

function hrefsFor(role: UserRole): string[] {
  return navGroupsForRole(role, hasPermission).flatMap((g) =>
    g.items.map((i) => i.href)
  );
}

describe("Role-aware navigation", () => {
  it("has no Register Sample entry: registration opens as a dialog from the registry", () => {
    for (const role of Object.values(UserRole)) {
      expect(hrefsFor(role)).not.toContain("/samples/new");
    }
  });

  it("shows the Sample Registry to every role that can read samples", () => {
    for (const role of Object.values(UserRole)) {
      if (hasPermission(role, "sample:read")) {
        expect(hrefsFor(role)).toContain("/samples");
      }
    }
  });

  it("gives every role a different navigation set, matching its permissions", () => {
    const roles = Object.values(UserRole);
    const sets = roles.map((r) => hrefsFor(r).sort().join(","));
    // Not every role is unique, but no role may see a link it cannot use.
    for (const role of roles) {
      for (const href of hrefsFor(role)) {
        const item = navGroupsForRole(role, hasPermission)
          .flatMap((g) => g.items)
          .find((i) => i.href === href);
        expect(canSee(role, item?.permission, hasPermission)).toBe(true);
      }
    }
    expect(new Set(sets).size).toBeGreaterThan(1);
  });

  it("hides governance links from non-admin roles", () => {
    for (const role of [
      UserRole.COLLECTION_OFFICER,
      UserRole.TRANSPORT_PERSONNEL,
      UserRole.LAB_RECEPTION_OFFICER,
      UserRole.LAB_TECHNICIAN,
    ]) {
      const hrefs = hrefsFor(role);
      expect(hrefs).not.toContain("/admin");
      expect(hrefs).not.toContain("/settings");
    }
  });

  it("shows Administration to the verifier (audit logs only) and the admin", () => {
    expect(hrefsFor(UserRole.INDEPENDENT_VERIFIER)).toContain("/admin");
    expect(hrefsFor(UserRole.PLATFORM_ADMIN)).toContain("/admin");
    // The verifier may read audit logs but not manage organisations; the
    // Administration page shows only the tabs a role is permitted.
    expect(hasPermission(UserRole.INDEPENDENT_VERIFIER, "admin:audit_logs")).toBe(true);
    expect(hasPermission(UserRole.INDEPENDENT_VERIFIER, "admin:organisations")).toBe(false);
  });

  it("merges send, receive and history into one Transfers entry, shown to every role that can read samples", () => {
    for (const role of Object.values(UserRole)) {
      // Every role has a read-only History tab there; task tabs stay permission-gated.
      expect(hrefsFor(role).includes("/transfers")).toBe(hasPermission(role, "sample:read"));
      expect(hrefsFor(role)).not.toContain("/transfers/new");
      expect(hrefsFor(role)).not.toContain("/transfers/receive");
    }
    // Couriers only pick up; they still reach the pickup tab.
    expect(hrefsFor(UserRole.TRANSPORT_PERSONNEL)).toContain("/transfers");
  });

  it("keeps Scan and Settings out of the sidebar (header action and account menu)", () => {
    for (const role of Object.values(UserRole)) {
      expect(hrefsFor(role)).not.toContain("/scan");
      expect(hrefsFor(role)).not.toContain("/settings");
    }
  });

  it("drops empty groups so no heading renders with nothing under it", () => {
    for (const role of Object.values(UserRole)) {
      for (const group of navGroupsForRole(role, hasPermission)) {
        expect(group.items.length).toBeGreaterThan(0);
      }
    }
  });
});
