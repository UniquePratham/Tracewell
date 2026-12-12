import type { LifecycleStage } from "@prisma/client";

export const LIFECYCLE_STAGES: readonly LifecycleStage[] = [
  "REGISTERED",
  "COLLECTED",
  "SEALED",
  "DISPATCHED",
  "IN_TRANSIT",
  "RECEIVED",
  "VERIFIED",
  "PROCESSING",
  "TESTED",
  "RESULT_PUBLISHED",
  "ARCHIVED",
] as const;

export const ALLOWED_STAGE_TRANSITIONS: Record<LifecycleStage, LifecycleStage[]> = {
  REGISTERED: ["COLLECTED"],
  COLLECTED: ["SEALED"],
  SEALED: ["DISPATCHED"],
  DISPATCHED: ["IN_TRANSIT", "RECEIVED"],
  IN_TRANSIT: ["RECEIVED"],
  RECEIVED: ["VERIFIED"],
  VERIFIED: ["PROCESSING"],
  PROCESSING: ["TESTED"],
  TESTED: ["RESULT_PUBLISHED"],
  RESULT_PUBLISHED: ["ARCHIVED"],
  ARCHIVED: [],
};

export function isValidLifecycleTransition(
  from: LifecycleStage,
  to: LifecycleStage
): boolean {
  return ALLOWED_STAGE_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * The single forward stage an operator is offered next. Stages with more than
 * one legal successor (DISPATCHED) resolve to the first, which is the one the
 * UI presents; the API still accepts any legal transition.
 */
export const NEXT_STAGE: Partial<Record<LifecycleStage, LifecycleStage>> = {
  REGISTERED: "COLLECTED",
  COLLECTED: "SEALED",
  SEALED: "DISPATCHED",
  DISPATCHED: "IN_TRANSIT",
  IN_TRANSIT: "RECEIVED",
  RECEIVED: "VERIFIED",
  VERIFIED: "PROCESSING",
  PROCESSING: "TESTED",
  TESTED: "RESULT_PUBLISHED",
  RESULT_PUBLISHED: "ARCHIVED",
};

export function getStageIndex(stage: LifecycleStage): number {
  return LIFECYCLE_STAGES.indexOf(stage);
}
