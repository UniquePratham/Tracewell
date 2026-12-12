import { createHash } from "node:crypto";
import type { IdentityStatus, UserRole } from "@prisma/client";

/** Staff or employee number issued by the person's own organisation. */
export const SERVICE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\-_/.]{2,39}$/;

export function normaliseServiceId(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Lookup hash, scoped to the organisation, so the same number in two organisations never collides. */
export function hashServiceId(organisationId: string, serviceId: string): string {
  return createHash("sha256").update(`${organisationId}:${normaliseServiceId(serviceId)}`).digest("hex");
}

/** Shows only the last four characters. */
export function maskServiceId(serviceId: string | null | undefined): string | null {
  if (!serviceId) return null;
  const tail = serviceId.slice(-4);
  return `${"•".repeat(Math.max(4, serviceId.length - 4))}${tail}`;
}

/**
 * Who may approve a sign-up: an approver of the same organisation, or a
 * platform administrator for any organisation. Nobody approves themselves.
 */
export function canApproveFor(
  approver: { userId: string; role: UserRole; organisationId: string; canApproveMembers: boolean | null },
  target: { id: string; organisationId: string }
): boolean {
  if (approver.userId === target.id) return false;
  if (approver.role === "PLATFORM_ADMIN") return true;
  return approver.canApproveMembers === true && approver.organisationId === target.organisationId;
}

export function isApprover(u: { role: UserRole; canApproveMembers: boolean | null }): boolean {
  return u.role === "PLATFORM_ADMIN" || u.canApproveMembers === true;
}

export type IdentityView = {
  status: IdentityStatus | "LEGACY";
  serviceIdMasked: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  verifiedOrgName: string | null;
  note: string | null;
};
