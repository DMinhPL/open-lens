import { hasStatusMapping } from "@/core/domain/status-groups";
import type { MemberTicketRef, MemberWorkloadStat } from "@/core/domain/types";

/**
 * Derived rows and columns for the Team breakdown table. Every value is built from the
 * per-member counts and tickets that `computeMemberWorkload` already produced, so the
 * table's numbers cannot drift from the report.
 */

export const UNASSIGNED_MEMBER = "Unassigned";
export const ALL_MEMBERS_LABEL = "All members";

/** Remaining = not finished and not dropped: Open + Pending + Active. */
export function isRemainingTicket(ticket: MemberTicketRef): boolean {
  return ticket.statusColumn === "open" || ticket.statusColumn === "pending" || ticket.statusColumn === "active";
}

export function remainingCount(member: MemberWorkloadStat): number {
  return member.openCount + member.pendingCount + member.activeCount;
}

/** Keeps the report's order (total desc, then name) but pins the Unassigned row last. */
export function orderBreakdownRows(members: MemberWorkloadStat[]): MemberWorkloadStat[] {
  return [
    ...members.filter((member) => member.memberName !== UNASSIGNED_MEMBER),
    ...members.filter((member) => member.memberName === UNASSIGNED_MEMBER),
  ];
}

/** The totals row: every count summed, every ticket listed, so its cells drill down like a member row. */
export function breakdownTotals(members: MemberWorkloadStat[]): MemberWorkloadStat {
  const total: MemberWorkloadStat = {
    memberId: -1,
    memberName: ALL_MEMBERS_LABEL,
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
  for (const member of members) {
    total.taskCount += member.taskCount;
    total.bugCount += member.bugCount;
    total.feedbackCount += member.feedbackCount;
    total.otherTypeCount += member.otherTypeCount;
    total.openCount += member.openCount;
    total.pendingCount += member.pendingCount;
    total.activeCount += member.activeCount;
    total.doneCount += member.doneCount;
    total.cancelledCount += member.cancelledCount;
    total.overdueCount += member.overdueCount;
    total.totalCount += member.totalCount;
    total.tickets.push(...member.tickets);
  }
  return total;
}

/** Tickets whose status is in no shared mapping; they sit in a column only by OpenProject's `isClosed` flag (D5). */
export function unmappedStatusTickets(members: MemberWorkloadStat[]): MemberTicketRef[] {
  return members.flatMap((member) => member.tickets.filter((ticket) => !hasStatusMapping(ticket.status)));
}
