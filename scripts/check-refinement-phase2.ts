// Regression checks for dashboard refinement Phase 2 (R4, R5): docs/plans/openlens-refinement-phase-0-audit.md.
import assert from "node:assert/strict";
import { computeMemberWorkload } from "@/core/domain/pm-stats";
import {
  ALL_MEMBERS_LABEL,
  breakdownTotals,
  isRemainingTicket,
  orderBreakdownRows,
  remainingCount,
  unmappedStatusTickets,
} from "@/core/domain/member-breakdown";
import { computeStatusBreakdown } from "@/core/domain/stats";
import { computeAllTypeRemaining } from "@/core/domain/workload-report";
import { slicePercent } from "@/feature/dashboard/components/donut-percent";
import type { OpenProjectProjectMember, OpenProjectStatus, WorkPackage } from "@/core/domain/types";

function wp(id: number, type: string, statusLabel: string, assignee: string): WorkPackage {
  return {
    id,
    subject: `Fixture ${id}`,
    type,
    status: statusLabel as WorkPackage["status"],
    statusLabel,
    priority: "Normal",
    project: "fixture",
    assignee,
    author: "A",
    createdAt: "2026-01-01T09:00:00Z",
    updatedAt: "2026-01-02T09:00:00Z",
    percentDone: 0,
  };
}

// "Scheduled" is in OpenProject's catalog but in no shared mapping.
const statuses: OpenProjectStatus[] = [
  { id: 1, name: "Open", isClosed: false },
  { id: 2, name: "In Progress", isClosed: false },
  { id: 3, name: "Done", isClosed: true },
  { id: 4, name: "Cancelled", isClosed: true },
  { id: 5, name: "Scheduled", isClosed: false },
] as OpenProjectStatus[];
const members = [{ id: 1, name: "Alice" }, { id: 2, name: "Bob" }] as OpenProjectProjectMember[];

const tickets = [
  wp(1, "Task", "Open", "Alice"),
  wp(2, "Bug", "In Progress", "Alice"),
  wp(3, "Task", "Done", "Alice"),
  wp(4, "Bug", "Pending", "Bob"),
  wp(5, "User Story", "Cancelled", "Bob"),
  wp(6, "Task", "Open", ""), // Unassigned
  wp(7, "Task", "Open", ""),
  wp(8, "Task", "Open", ""),
  wp(9, "Bug", "Scheduled", "Bob"), // unmapped
  wp(10, "Task", "Ready to Demo", "Alice"), // mapped through the User Story list
];

// --- R4: Team breakdown totals, Remaining and Unassigned ordering ---
const stats = computeMemberWorkload(tickets, members, statuses);
assert.equal(stats[0].memberName, "Alice", "report keeps total-desc order");
assert.ok(stats.some((row) => row.memberName === "Unassigned"), "Unassigned row present");
const ordered = orderBreakdownRows(stats);
assert.equal(ordered.at(-1)?.memberName, "Unassigned", "Unassigned pinned last");
assert.equal(ordered.length, stats.length, "ordering keeps every row");

const totals = breakdownTotals(stats);
assert.equal(totals.memberName, ALL_MEMBERS_LABEL);
assert.equal(totals.totalCount, tickets.length, "totals row counts every ticket once");
assert.equal(totals.tickets.length, tickets.length, "totals row drills to every ticket");
assert.equal(totals.taskCount + totals.bugCount + totals.otherTypeCount, totals.totalCount, "type columns add up");
assert.equal(
  totals.openCount + totals.pendingCount + totals.activeCount + totals.doneCount + totals.cancelledCount,
  totals.totalCount,
  "status columns add up",
);
for (const key of ["taskCount", "bugCount", "openCount", "activeCount", "doneCount", "cancelledCount", "overdueCount"] as const) {
  assert.equal(totals[key], stats.reduce((sum, row) => sum + row[key], 0), `totals ${key} = sum of rows`);
}

const alice = stats.find((row) => row.memberName === "Alice")!;
// Alice: Open, In Progress, Done, Ready to Demo (review → Active) → Remaining 3.
assert.equal(remainingCount(alice), 3, "Remaining = Open + Pending + Active");
assert.equal(alice.tickets.filter(isRemainingTicket).length, remainingCount(alice), "Remaining drill matches its count");
assert.equal(remainingCount(totals), totals.tickets.filter(isRemainingTicket).length, "totals Remaining drill matches");

// --- R5: unmapped statuses are reported explicitly ---
const unmapped = unmappedStatusTickets(stats);
assert.deepEqual(unmapped.map((ticket) => ticket.id), [9], "only the Scheduled ticket is unmapped");
assert.equal(unmapped[0].statusColumn, "active", "column placement still uses the isClosed fallback");

const remaining = computeAllTypeRemaining(tickets, statuses);
assert.deepEqual(remaining.unmappedStatuses.tickets.map((ticket) => ticket.id), [9], "/workload: a catalog status is not mapped by itself (L8)");
assert.ok(!remaining.byType.flatMap((row) => row.tickets).some((ticket) => ticket.id === 9), "/workload: unmapped ticket kept out of the population");

// Status donut: statuses missing from the catalog are appended, not dropped (L7).
const breakdown = computeStatusBreakdown(tickets, statuses.map((status) => status.name));
assert.equal(breakdown.reduce((sum, row) => sum + row.count, 0), tickets.length, "donut slices add up to every ticket");
assert.deepEqual(breakdown.slice(0, 5).map((row) => row.status), ["Open", "In Progress", "Done", "Cancelled", "Scheduled"], "catalog order kept first");
assert.deepEqual(breakdown.slice(5).map((row) => [row.status, row.count]), [["Pending", 1], ["Ready to Demo", 1]], "unlisted statuses appended by count, then name");

// Donut percentages.
assert.equal(slicePercent(37, 409), "9%");
assert.equal(slicePercent(1, 409), "<1%");
assert.equal(slicePercent(0, 409), "0%");
assert.equal(slicePercent(5, 0), "0%");
assert.equal(slicePercent(409, 409), "100%");

console.log("GREEN: refinement phase 2 checks passed");
