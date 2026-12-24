import type {
  MemberTicketRef,
  MemberWorkloadStat,
  OpenProjectProjectMember,
  OpenProjectStatus,
  ProjectOverviewStats,
  WorkPackage,
} from "@/core/domain/types";
import { DEV_WORK_TYPE_KEYS, toDevWorkType } from "@/core/domain/work-types";
import { canBeOverdue, getStatusGroup, type StatusGroup } from "@/core/domain/status-groups";
import { getDeadlineUrgency } from "@/core/domain/work-package-filters";
import { effectiveDeadline } from "@/core/domain/local-time";
export { effectiveDeadline } from "@/core/domain/local-time";

/**
 * Team-wide (multi-assignee) aggregation for the Project Manager mode. Kept decoupled from
 * `core/domain/stats.ts` — which computes single-user dashboard stats — since these functions
 * fold in a `members` list to seed zero-count rows and need per-assignee grouping that the
 * single-user computations have no use for. "Done", "cancelled" and "can be overdue" come from
 * the shared status groups (`core/domain/status-groups.ts`), the same groups the flow charts use.
 */
function emptyMemberStat(memberId: number, memberName: string): MemberWorkloadStat {
  return {
    memberId,
    memberName,
    taskCount: 0,
    bugCount: 0,
    feedbackCount: 0,
    otherTypeCount: 0,
    openCount: 0,
    pendingCount: 0,
    activeCount: 0,
    doneCount: 0,
    cancelledCount: 0,
    overdueCount: 0,
    totalCount: 0,
    tickets: [],
  };
}

function statusGroupOf(wp: WorkPackage, statuses: OpenProjectStatus[] | null | undefined): StatusGroup {
  return getStatusGroup(wp.statusLabel ?? wp.status, statuses);
}

/** The developer-set Release Dev date is the authoritative deadline; OpenProject's due date is used only when it is absent. */
/** Past its deadline while development is not yet finished. */
export function isOverdue(wp: WorkPackage, group: StatusGroup): boolean {
  if (!canBeOverdue(group)) return false;
  return getDeadlineUrgency(effectiveDeadline(wp), false, 0) === "overdue";
}

const STATUS_COLUMN_BY_GROUP: Record<StatusGroup, MemberTicketRef["statusColumn"]> = {
  open: "open",
  pending: "pending",
  inProgress: "active",
  review: "active",
  done: "done",
  cancelled: "cancelled",
};

/**
 * Sorts one ticket into the Team breakdown's type and status columns. Counts are derived from this.
 * Also used for the workload charts' ticket lists (core/domain/workload.ts).
 */
export function toMemberTicketRef(wp: WorkPackage, statuses: OpenProjectStatus[] | null | undefined): MemberTicketRef {
  const group = statusGroupOf(wp, statuses);
  const type = toDevWorkType(wp.type);
  return {
    id: wp.id,
    subject: wp.subject,
    type: wp.type,
    status: wp.statusLabel ?? wp.status,
    deadline: effectiveDeadline(wp),
    typeColumn: type ? DEV_WORK_TYPE_KEYS[type] : "other",
    statusColumn: STATUS_COLUMN_BY_GROUP[group],
    overdue: isOverdue(wp, group),
  };
}

/**
 * Per-member breakdown of a project's work packages. Seeds every project member with a
 * zero-count entry first so members with no assigned work still show up, then folds in each
 * work package under its assignee's bucket (creating one on the fly, `memberId: 0`, for an
 * assignee who isn't a current project member — e.g. someone who has since left the team).
 * Sorted by total workload desc, then name.
 */
export function computeMemberWorkload(
  workPackages: WorkPackage[],
  members: OpenProjectProjectMember[],
  statuses: OpenProjectStatus[] | null | undefined,
): MemberWorkloadStat[] {
  const byName = new Map<string, MemberWorkloadStat>();
  for (const member of members) {
    byName.set(member.name, emptyMemberStat(member.id, member.name));
  }

  for (const wp of workPackages) {
    const key = wp.assignee || "Unassigned";
    const entry = byName.get(key) ?? emptyMemberStat(0, key);

    const ticket = toMemberTicketRef(wp, statuses);
    if (ticket.typeColumn === "task") entry.taskCount += 1;
    else if (ticket.typeColumn === "bug") entry.bugCount += 1;
    else if (ticket.typeColumn === "feedback") entry.feedbackCount += 1;
    else entry.otherTypeCount += 1;

    if (ticket.statusColumn === "open") entry.openCount += 1;
    else if (ticket.statusColumn === "pending") entry.pendingCount += 1;
    else if (ticket.statusColumn === "active") entry.activeCount += 1;
    else if (ticket.statusColumn === "done") entry.doneCount += 1;
    else entry.cancelledCount += 1;

    if (ticket.overdue) entry.overdueCount += 1;
    entry.totalCount += 1;
    entry.tickets.push(ticket);

    byName.set(key, entry);
  }

  return Array.from(byName.values()).sort(
    (a, b) => b.totalCount - a.totalCount || a.memberName.localeCompare(b.memberName),
  );
}

/**
 * Project-wide totals for the Project Manager mode's summary stat cards.
 *
 * Scope: every work package of the selected project, of any type, with no date filter (a current
 * snapshot). Status groups come from `getStatusGroup` (core/domain/status-groups.ts).
 *
 * Formulas:
 *   totalCount     = number of work packages
 *   openCount      = count(status is exactly "Open")                      → "Open tickets" card
 *   doneCount      = count(group = done)       Developed, Done, Confirmed, Closed, Deployed Live
 *   cancelledCount = count(group = cancelled)  Cancelled, Rejected
 *   overdueCount   = count(group ∈ {open, pending, inProgress}
 *                          AND deadline < today)                          → "Overdue tickets" card
 *                    where deadline = Release Dev Date (customField25), else OpenProject due date
 *   memberCount    = number of project members                            → "Team members" card
 *   completionRate = round(doneCount / (totalCount − cancelledCount) × 100) → "Completion rate" card
 *                    null when totalCount − cancelledCount = 0 (no tickets, or all cancelled)
 *
 * Example: 10 tickets, 4 done, 2 cancelled → completionRate = round(4 / (10 − 2) × 100) = 50.
 */
export function computeProjectOverview(
  workPackages: WorkPackage[],
  members: OpenProjectProjectMember[],
  statuses: OpenProjectStatus[] | null | undefined,
): ProjectOverviewStats {
  let openCount = 0;
  let doneCount = 0;
  let cancelledCount = 0;
  let overdueCount = 0;

  for (const wp of workPackages) {
    const group = statusGroupOf(wp, statuses);
    // doneCount += 1 when group = done; cancelledCount += 1 when group = cancelled.
    if (group === "done") doneCount += 1;
    else if (group === "cancelled") cancelledCount += 1;
    // overdueCount += 1 when development is not finished (open, pending, inProgress) AND deadline < today.
    if (isOverdue(wp, group)) overdueCount += 1;
    // openCount += 1 when the status is exactly "Open". The card keeps this literal definition (OL-HWBMAB),
    // unlike the Team breakdown's Open column, which is the whole "open" group.
    if ((wp.statusLabel ?? wp.status) === "Open") openCount += 1;
  }

  // totalCount = all work packages, whatever their type or status.
  const totalCount = workPackages.length;
  // eligibleCount = totalCount − cancelledCount: dropped work counts neither for nor against completion.
  const eligibleCount = totalCount - cancelledCount;
  return {
    totalCount,
    openCount,
    doneCount,
    cancelledCount,
    overdueCount,
    // memberCount = project members, including those with no tickets.
    memberCount: members.length,
    // completionRate = round(doneCount / eligibleCount × 100), or null when eligibleCount = 0.
    completionRate: eligibleCount === 0 ? null : Math.round((doneCount / eligibleCount) * 100),
  };
}
