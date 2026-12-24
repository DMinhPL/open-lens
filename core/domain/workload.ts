import { toMemberTicketRef } from "@/core/domain/pm-stats";
import { isDevWorkType } from "@/core/domain/work-types";
import { canBeOverdue, getStatusGroup } from "@/core/domain/status-groups";
import { computeTaskBugWorkload } from "@/core/domain/stats";
import type {
  MemberTicketRef,
  OpenProjectStatus,
  TaskBugWorkloadEntry,
  WorkPackage,
  WorkloadGroupBy,
} from "@/core/domain/types";

/**
 * Task/Bug work a developer still has to do: status group open, pending or inProgress, i.e. development
 * not finished. QC (Resolved, In Reviewed), finished (Developed, Done, …) and cancelled work are excluded.
 * Known statuses don't depend on `statuses`, so the result doesn't change once the status list loads.
 * Plan: docs/plans/fix-open-workload-chart.md.
 */
export function isOpenDevelopmentWork(
  workPackage: WorkPackage,
  statuses: OpenProjectStatus[] | null | undefined,
): boolean {
  return canBeOverdue(getStatusGroup(workPackage.statusLabel ?? workPackage.status, statuses));
}

function isTaskOrBug(workPackage: WorkPackage): boolean {
  return isDevWorkType(workPackage.type);
}

/**
 * Open Task/Bug workload per group key (assignee, priority or project), keeping only keys that have
 * open work. Shared by the Workload page and the Project Manager report so both charts agree.
 * Each entry carries the tickets behind its bar (`tickets`), so a click can list them.
 */
export function computeOpenTaskBugWorkload(
  workPackages: WorkPackage[],
  groupBy: WorkloadGroupBy,
  initialKeys: Iterable<string>,
  statuses: OpenProjectStatus[] | null | undefined,
): TaskBugWorkloadEntry[] {
  const open = workPackages.filter((workPackage) => isOpenDevelopmentWork(workPackage, statuses));

  const ticketsByKey = new Map<string, MemberTicketRef[]>();
  for (const workPackage of open) {
    if (!isTaskOrBug(workPackage)) continue;
    const key = workPackage[groupBy];
    const tickets = ticketsByKey.get(key) ?? [];
    tickets.push(toMemberTicketRef(workPackage, statuses));
    ticketsByKey.set(key, tickets);
  }

  return computeTaskBugWorkload(open, groupBy, initialKeys)
    .filter((entry) => entry.taskCount + entry.bugCount + entry.feedbackCount > 0)
    .map((entry) => ({ ...entry, tickets: ticketsByKey.get(entry.key) ?? [] }));
}
