import type { UserRole } from "@prisma/client";
import type { Permission } from "@/lib/rbac";

/**
 * Navigation is derived from the same permission table the API enforces, so a
 * link can never appear for a role that would be rejected on click. A route
 * with no `permission` is readable by any signed-in user.
 */
export interface NavItem {
  href: string;
  label: string;
  /** One permission, or a list where holding any one is enough. */
  permission?: Permission | Permission[];
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "Operations",
    items: [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/samples", label: "Sample Registry", permission: "sample:read" },
    ],
  },
  {
    title: "Chain of custody",
    items: [
      {
        href: "/transfers",
        label: "Transfers",
        permission: ["transfer:initiate", "transfer:receive", "transfer:pickup", "sample:read"],
      },
      { href: "/lineage", label: "Lineage Explorer", permission: "sample:read" },
      { href: "/evidence", label: "Evidence Vault", permission: "evidence:read" },
      {
        href: "/testing",
        label: "Testing & Results",
        permission: "sample:process_and_test",
      },
    ],
  },
  {
    title: "Trust & integrity",
    items: [
      { href: "/incidents", label: "Incident Centre", permission: "incident:read" },
      {
        href: "/credentials",
        label: "Sethu Credentials",
        permission: "sethu:issue_credential",
      },
      { href: "/verify", label: "Public Verification" },
    ],
  },
  {
    title: "Governance",
    items: [
      {
        href: "/admin",
        label: "Administration",
        permission: ["admin:organisations", "admin:audit_logs"],
      },
    ],
  },
];

/** Global actions that live outside the sidebar (header and account menu). */
export const SCAN_PERMISSION: Permission = "sample:read";
export const SETTINGS_PERMISSION: Permission = "admin:templates";

export function canSee(
  role: UserRole,
  permission: NavItem["permission"],
  hasPermission: (role: UserRole, permission: Permission) => boolean
): boolean {
  if (!permission) return true;
  const list = Array.isArray(permission) ? permission : [permission];
  return list.some((p) => hasPermission(role, p));
}

/**
 * Filters the navigation for a role. Groups that end up empty are dropped so a
 * role never sees a heading with nothing under it.
 */
export function navGroupsForRole(
  role: UserRole,
  hasPermission: (role: UserRole, permission: Permission) => boolean
): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      canSee(role, item.permission, hasPermission)
    ),
  })).filter((group) => group.items.length > 0);
}
