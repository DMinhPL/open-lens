// Regression check for the PM Team breakdown table and summary cards.
// Plan: docs/plans/fix-team-breakdown-counts.md. Run: npx tsx scripts/check-member-breakdown.ts (exits 1 on failure).
import { computeMemberWorkload, computeProjectOverview } from "@/core/domain/pm-stats";
import type {
  MemberWorkloadStat,
  OpenProjectProjectMember,
  OpenProjectStatus,
  WorkPackage,
} from "@/core/domain/types";

const PAST = "2026-11-01";
const FUTURE = "2999-01-01";

// isClosed flags as on the live instance: Done, Cancelled and Rejected closed; Developed and Resolved not.
const STATUS_NAMES = [
  "Open", "New", "Pending", "In Progress", "Resolved", "In Reviewed", "Developed", "Done", "Confirmed",
  "Closed", "Cancelled", "Rejected", "Specified", "Ready to SAT", "Deployed Live", "Mystery Closed", "Mystery Open",
];
const CLOSED_FLAGS = new Set(["Done", "Closed", "Cancelled", "Rejected", "Mystery Closed", "Deployed Live"]);
const statuses: OpenProjectStatus[] = STATUS_NAMES.map((name, position) => ({
  id: position + 1, name, isClosed: CLOSED_FLAGS.has(name), color: "", isDefault: false, position,
}));

let nextId = 1;
function wp(assignee: string, type: string, statusLabel: string, releaseDev = "", dueDate = ""): WorkPackage {
  return {
    id: nextId++, subject: "", type, status: "New", statusLabel, priority: "Normal", priorityLabel: "Normal",
    project: "P", assignee, author: "A", createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z",
    startDate: "", dueDate, derivedDueDate: "", customField25: releaseDev, percentDone: 0, spentHours: 0,
  } as unknown as WorkPackage;
}

const members = [{ id: 7, name: "Nam" }, { id: 8, name: "Hoi" }] as unknown as OpenProjectProjectMember[];
let failures = 0;
function expect(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}
const row = (rows: MemberWorkloadStat[], name: string) => rows.find((r) => r.memberName === name);
const pick = (r: MemberWorkloadStat | undefined) =>
  r && {
    tasks: r.taskCount, bugs: r.bugCount, other: r.otherTypeCount,
    open: r.openCount, pending: r.pendingCount, active: r.activeCount, done: r.doneCount, cancelled: r.cancelledCount,
    overdue: r.overdueCount, total: r.totalCount,
  };

// 1. Reproduction from the plan: five tickets for Nam.
{
  const rows = computeMemberWorkload([
    wp("Nam", "Task", "Developed", PAST),
    wp("Nam", "Bug", "Resolved", PAST),
    wp("Nam", "Task", "Cancelled", PAST),
    wp("Nam", "Task", "In Progress"),
    wp("Nam", "User Story", "Open"),
  ], members, statuses);
  expect("reproduction row", pick(row(rows, "Nam")), {
    tasks: 3, bugs: 1, other: 1, open: 1, pending: 0, active: 2, done: 1, cancelled: 1, overdue: 0, total: 5,
  });
}

// 2. D1: QC is not overdue. 3. F1: not-started / pending / in-progress past deadline are overdue.
{
  const rows = computeMemberWorkload([
    wp("Nam", "Bug", "Resolved", PAST),
    wp("Nam", "Bug", "In Reviewed", PAST),
    wp("Hoi", "Task", "Open", PAST),
    wp("Hoi", "Task", "Pending", PAST),
    wp("Hoi", "Task", "In Progress", PAST),
  ], members, statuses);
  expect("QC past deadline is not overdue", row(rows, "Nam")?.overdueCount, 0);
  expect("open/pending/in-progress past deadline are overdue", row(rows, "Hoi")?.overdueCount, 3);
}

// 4. Deadline rules: due date used when Release Dev Date is empty; future and missing dates are not overdue.
{
  const rows = computeMemberWorkload([
    wp("Nam", "Task", "In Progress", "", PAST),
    wp("Nam", "Task", "In Progress", FUTURE, PAST),
    wp("Nam", "Task", "In Progress"),
  ], members, statuses);
  expect("due-date fallback, Release Dev Date wins, no date", row(rows, "Nam")?.overdueCount, 1);
}

// 5. Unknown statuses fall back to OpenProject isClosed. 6. User Story statuses (D8, D9).
{
  const rows = computeMemberWorkload([
    wp("Nam", "Task", "Mystery Closed", PAST),
    wp("Nam", "Task", "Mystery Open", PAST),
    wp("Hoi", "User Story", "Ready to SAT", PAST),
    wp("Hoi", "User Story", "Deployed Live", PAST),
    wp("Hoi", "User Story", "Specified", PAST),
  ], members, statuses);
  expect("unknown status: isClosed -> done, otherwise active and overdue", pick(row(rows, "Nam")), {
    tasks: 2, bugs: 0, other: 0, open: 0, pending: 0, active: 1, done: 1, cancelled: 0, overdue: 1, total: 2,
  });
  expect("user story: SAT active, Deployed Live done, Specified open and overdue", pick(row(rows, "Hoi")), {
    tasks: 0, bugs: 0, other: 3, open: 1, pending: 0, active: 1, done: 1, cancelled: 0, overdue: 1, total: 3,
  });
}

// 7. Invariants over a mixed set, several members plus Unassigned.
{
  const all = STATUS_NAMES.flatMap((status, i) => [
    wp(["Nam", "Hoi", "", "Ex-member"][i % 4], ["Task", "Bug", "User Story", "Epic"][i % 4], status, i % 2 ? PAST : ""),
  ]);
  const rows = computeMemberWorkload(all, members, statuses);
  const overview = computeProjectOverview(all, members, statuses);
  for (const r of rows) {
    const byType = r.taskCount + r.bugCount + r.otherTypeCount;
    const byStatus = r.openCount + r.pendingCount + r.activeCount + r.doneCount + r.cancelledCount;
    expect(`${r.memberName}: type columns add up to total`, byType, r.totalCount);
    expect(`${r.memberName}: status columns add up to total`, byStatus, r.totalCount);
    expect(`${r.memberName}: overdue <= open + pending + active`,
      r.overdueCount <= r.openCount + r.pendingCount + r.activeCount, true);
  }
  // Drill-down: each number equals the count of tickets listed for that cell.
  for (const r of rows) {
    const tickets = r.tickets ?? [];
    const listed = (predicate: (t: (typeof tickets)[number]) => boolean) => tickets.filter(predicate).length;
    expect(`${r.memberName}: ticket lists match every count`, {
      tasks: listed((t) => t.typeColumn === "task"),
      bugs: listed((t) => t.typeColumn === "bug"),
      other: listed((t) => t.typeColumn === "other"),
      open: listed((t) => t.statusColumn === "open"),
      pending: listed((t) => t.statusColumn === "pending"),
      active: listed((t) => t.statusColumn === "active"),
      done: listed((t) => t.statusColumn === "done"),
      cancelled: listed((t) => t.statusColumn === "cancelled"),
      overdue: listed((t) => t.overdue),
      total: tickets.length,
    }, {
      tasks: r.taskCount, bugs: r.bugCount, other: r.otherTypeCount, open: r.openCount, pending: r.pendingCount,
      active: r.activeCount, done: r.doneCount, cancelled: r.cancelledCount, overdue: r.overdueCount, total: r.totalCount,
    });
  }
  const sum = (f: (r: MemberWorkloadStat) => number) => rows.reduce((s, r) => s + f(r), 0);
  expect("rows add up to overview total", sum((r) => r.totalCount), overview.totalCount);
  expect("rows add up to overview done", sum((r) => r.doneCount), overview.doneCount);
  expect("rows add up to overview cancelled", sum((r) => r.cancelledCount), overview.cancelledCount);
  expect("rows add up to overview overdue", sum((r) => r.overdueCount), overview.overdueCount);
}

// 8. Completion rate = done / (total - cancelled); null when undefined. Open card keeps literal "Open" (OL-HWBMAB).
{
  const o = computeProjectOverview([
    wp("Nam", "Task", "Developed"), wp("Nam", "Task", "Done"), wp("Nam", "Task", "In Progress"),
    wp("Nam", "Task", "Cancelled"), wp("Nam", "Task", "Open"), wp("Nam", "Task", "New"),
  ], members, statuses);
  expect("completion rate 2/(6-1)", o.completionRate, 40);
  expect("open card counts literal Open only", o.openCount, 1);
  expect("all cancelled -> null", computeProjectOverview([wp("Nam", "Task", "Cancelled")], members, statuses).completionRate, null);
  expect("empty -> null", computeProjectOverview([], members, statuses).completionRate, null);
}

console.log(failures ? `\nRED: ${failures} check(s) failed` : "\nGREEN: all checks passed");
process.exit(failures ? 1 : 0);
