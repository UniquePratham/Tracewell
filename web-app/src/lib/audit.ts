import { prisma } from "./db";
import type { Prisma } from "@prisma/client";

export async function recordAuditLog(input: {
  actorUserId?: string | null;
  organisationId?: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  outcome: "SUCCESS" | "BLOCKED" | "FAILURE";
  ipAddress?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        organisationId: input.organisationId ?? null,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        outcome: input.outcome,
        ipAddress: input.ipAddress ?? null,
        detailsJson: (input.details ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch {
    // Audit logging should not crash primary error handling when DB is unavailable in tests
  }
}
