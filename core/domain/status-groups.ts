import { getCfdStage, type CfdStage } from "@/core/domain/cfd-stages";
import type { OpenProjectStatus } from "@/core/domain/types";

/**
 * Where a ticket stands in the team's workflow, for counts that cover every type
 * (Team breakdown table, Project Manager summary cards).
 *
 * Task/Bug statuses come from `CFD_STAGES`, so these counts and the flow charts agree.
 * User Story statuses, which the Task/Bug-only CFD does not list, are added here.
 * Plan: docs/plans/fix-team-breakdown-counts.md.
 */
export type StatusGroup = "open" | "pending" | "inProgress" | "review" | "done" | "cancelled";

const GROUP_BY_CFD_STAGE: Record<Exclude<CfdStage, "unknown" | "unmapped">, StatusGroup> = {
  backlog: "open",
  pending: "pending",
  inProgress: "inProgress",
  qc: "review",
  done: "done",
};

/** User Story statuses not covered by `CFD_STAGES` (decisions D8, D9). */
const USER_STORY_GROUP_BY_STATUS: Record<string, StatusGroup> = {
  "in specification": "open",
  specified: "open",
  ready: "open",
  "ready to demo": "review",
  "deployed demo": "review",
  "ready to sat": "review",
  "done sat": "review",
  deploying: "review",
  "ready to live": "review",
  "deployed live": "done",
};

/**
 * Group for a status name. Names in no list fall back to OpenProject's `isClosed` flag:
 * closed counts as done, anything else as in progress.
 */
export function getStatusGroup(statusName: string, statuses: OpenProjectStatus[] | null | undefined): StatusGroup {
  const stage = getCfdStage(statusName);
  if (stage === null) return "cancelled";
  if (stage !== undefined && stage !== "unknown" && stage !== "unmapped") return GROUP_BY_CFD_STAGE[stage];

  const userStoryGroup = USER_STORY_GROUP_BY_STATUS[statusName.trim().toLowerCase()];
  if (userStoryGroup) return userStoryGroup;

  const match = statuses?.find((status) => status.name === statusName);
  return match?.isClosed ? "done" : "inProgress";
}

/**
 * True when a status name is in one of the shared mappings: a CFD stage, the excluded
 * Cancelled/Rejected list, or the User Story list. Anything else is placed by `getStatusGroup`'s
 * `isClosed` fallback, and the reports show it as unmapped (decision D5).
 */
export function hasStatusMapping(statusName: string): boolean {
  return getCfdStage(statusName) !== undefined || statusName.trim().toLowerCase() in USER_STORY_GROUP_BY_STATUS;
}

/** A deadline can only be missed before development is finished (decision D1): QC and later never count as overdue. */
export function canBeOverdue(group: StatusGroup): boolean {
  return group === "open" || group === "pending" || group === "inProgress";
}
