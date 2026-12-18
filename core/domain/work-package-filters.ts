import type { WorkPackage } from "@/core/domain/types";
import { effectiveDeadline, localDateStart, startOfLocalDay } from "@/core/domain/local-time";

export type DeadlineUrgency = "overdue" | "soon" | null;

const RELEASE_DEV_WARNING_DAYS = Number(process.env.NEXT_PUBLIC_RELEASE_DEV_WARNING_DAYS) || 2;

/**
 * Generic "is this date overdue / approaching" check, shared by every single-date deadline
 * warning in the app (Release Dev date, task due date, ...). A `dateValue` is compared to
 * `now` in whole UTC days; `isDone` short-circuits to `null` since a finished item is never
 * overdue.
 *
 * @param dateValue - yyyy-MM-dd (or ISO datetime) deadline, e.g. `workPackage.dueDate`
 * @param isDone - true if the item is already in a completion state
 * @param warningDays - days-until-deadline threshold below which the result is `"soon"`
 */
export function getDeadlineUrgency(
  dateValue: string | null | undefined,
  isDone: boolean,
  warningDays: number,
  now = new Date(),
): DeadlineUrgency {
  if (!dateValue || isDone) return null;

  const deadline = localDateStart(dateValue);
  if (!deadline || Number.isNaN(deadline.getTime())) return null;

  const today = startOfLocalDay(now);
  const daysUntil = Math.round((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (daysUntil < 0) return "overdue";
  if (daysUntil <= warningDays) return "soon";
  return null;
}

/** Flags a ticket whose Release Dev date (customField25) is overdue or within the warning window, unless it's already done. */
export function getReleaseDevUrgency(workPackage: WorkPackage, now = new Date()): DeadlineUrgency {
  return getDeadlineUrgency(effectiveDeadline(workPackage), workPackage.percentDone >= 100, RELEASE_DEV_WARNING_DAYS, now);
}

export function getReleaseDevRowClassName(urgency: DeadlineUrgency) {
  if (urgency === "overdue") return "bg-red-100 hover:bg-red-200 dark:bg-red-900 dark:hover:bg-red-950/70";
  if (urgency === "soon") return "bg-red-300 hover:bg-red-200 dark:bg-red-950/80 dark:hover:bg-red-950/70";
  return undefined;
}

export function getReleaseDevCellClassName(urgency: DeadlineUrgency) {
  return urgency ? "font-semibold text-red-700 dark:text-red-400" : undefined;
}

export function getReleaseDevUrgencyLabel(urgency: DeadlineUrgency) {
  if (urgency === "overdue") return " — Release Dev date overdue";
  if (urgency === "soon") return " — Release Dev date approaching";
  return "";
}

export function matchesProject(workPackage: WorkPackage, selectedProject: string) {
  if (selectedProject === "all") return true;

  return workPackage.projectId === undefined
    ? workPackage.project === selectedProject
    : String(workPackage.projectId) === selectedProject;
}

export interface WorkPackageQueryFilters {
  status?: string | null;
  priority?: string | null;
  project?: string | null;
  assignee?: string | null;
}

/** Applies status/priority/project/assignee equality filters from query params, e.g. `?status=New&assignee=...`. */
export function filterWorkPackagesByQuery(
  workPackages: WorkPackage[],
  filters: WorkPackageQueryFilters,
): WorkPackage[] {
  return workPackages.filter((wp) => {
    if (filters.status && wp.status !== filters.status) return false;
    if (filters.priority && wp.priority !== filters.priority) return false;
    if (filters.project && wp.project !== filters.project) return false;
    if (filters.assignee && wp.assignee !== filters.assignee) return false;
    return true;
  });
}
