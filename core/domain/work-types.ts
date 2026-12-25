/**
 * The work package types OpenLens measures as development work: Task, Bug and Feedback.
 *
 * Feedback is its own category (its own count, colour and column wherever types are split), but it
 * follows the Task workflow: development is handed over at Developed or Done. Bugs hand over at
 * Resolved. Every report decides "is this development work?" through this module, so adding a type
 * means changing it here, not in each report.
 */
export const DEV_WORK_TYPES = ["Task", "Bug", "Feedback"] as const;
export type DevWorkType = (typeof DEV_WORK_TYPES)[number];

/** Lower-case keys used by count columns (`typeColumn`, workload segments). */
export type DevWorkTypeKey = "task" | "bug" | "feedback";
export const DEV_WORK_TYPE_KEYS: Record<DevWorkType, DevWorkTypeKey> = { Task: "task", Bug: "bug", Feedback: "feedback" };

/** The canonical type for an OpenProject type name (case and spaces ignored), or null when it is not development work. */
export function toDevWorkType(type: string | null | undefined): DevWorkType | null {
  switch (type?.trim().toLowerCase()) {
    case "task":
      return "Task";
    case "bug":
      return "Bug";
    case "feedback":
      return "Feedback";
    default:
      return null;
  }
}

export function isDevWorkType(type: string | null | undefined): boolean {
  return toDevWorkType(type) !== null;
}

/** OpenProject type names for the planning levels above development work (Story Map). */
export const USER_STORY_TYPE = "User Story";
export const EPIC_TYPE = "Epic";

/** True for a User Story (case and spaces ignored). */
export function isUserStoryType(type: string | null | undefined): boolean {
  return type?.trim().toLowerCase() === USER_STORY_TYPE.toLowerCase();
}

/** True for an Epic (case and spaces ignored). */
export function isEpicType(type: string | null | undefined): boolean {
  return type?.trim().toLowerCase() === EPIC_TYPE.toLowerCase();
}

/** Statuses (lower case) at which development is handed over: Bug → Resolved; Task and Feedback → Developed or Done. */
export function devHandoffStatuses(type: string | null | undefined): readonly string[] {
  return toDevWorkType(type) === "Bug" ? ["resolved"] : ["developed", "done"];
}
