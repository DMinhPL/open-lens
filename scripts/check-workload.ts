// Regression check for the "Open Task and Bug workload" charts (Workload page and PM page).
// Plan: docs/plans/fix-open-workload-chart.md. Run: npx tsx scripts/check-workload.ts (exits 1 on failure).
import { computeProjectManagerReport } from "@/core/domain/pm-report";
import type {
  OpenProjectProjectMember,
  OpenProjectStatus,
  TaskBugWorkloadEntry,
  WorkPackage,
} from "@/core/domain/types";

// Loaded lazily so this script can run (and fail) before core/domain/workload.ts exists.
type OpenWorkloadFn = (
  workPackages: WorkPackage[],
  groupBy: "assignee",
  initialKeys: Iterable<string>,
  statuses: OpenProjectStatus[] | null | undefined,
) => TaskBugWorkloadEntry[];

const STATUS_NAMES = [
  "Open", "New", "Pending", "In Progress", "Reopen", "Resolved", "In Reviewed", "Developed", "Done", "Cancelled",
];
// isClosed flags as on the live instance: only Done and Cancelled are closed.
const statuses: OpenProjectStatus[] = STATUS_NAMES.map((name, position) => ({
  id: position + 1, name, isClosed: name === "Done" || name === "Cancelled", color: "", isDefault: false, position,
}));
const members = [
  { id: 1, name: "Duy" },
  { id: 2, name: "Idle" },
] as unknown as OpenProjectProjectMember[];

let nextId = 1;
function wp(assignee: string, type: string, statusLabel: string): WorkPackage {
  return {
    id: nextId++, subject: "", type, status: "New", statusLabel, priority: "Normal", priorityLabel: "Normal",
    project: "P", assignee, author: "A", createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z",
    startDate: "", dueDate: "", derivedDueDate: "", customField25: "", percentDone: 0, spentHours: 0,
  } as unknown as WorkPackage;
}

// Duy: one Task per status, one Bug and one Feedback in progress, and a User Story (never counted).
const workPackages = [
  ...STATUS_NAMES.map((status) => wp("Duy", "Task", status)),
  wp("Duy", "Bug", "In Progress"),
  wp("Duy", "Feedback", "In Progress"),
  wp("Duy", "User Story", "In Progress"),
  wp("Idle", "Task", "Done"),
];
const EXPECTED: TaskBugWorkloadEntry[] = [{ key: "Duy", taskCount: 5, bugCount: 1, feedbackCount: 1 }]; // Open, New, Pending, In Progress, Reopen + 1 Bug + 1 Feedback

let failures = 0;
function expect(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

/** Counts only, so the comparison ignores the attached ticket lists. */
const countsOf = (entries: TaskBugWorkloadEntry[]) =>
  entries.map(({ key, taskCount, bugCount, feedbackCount }) => ({ key, taskCount, bugCount, feedbackCount }));

/** Click-through: each bar segment's ticket list must hold exactly the tickets it counts. */
function expectTicketListsMatch(label: string, entries: TaskBugWorkloadEntry[]) {
  for (const entry of entries) {
    const tickets = entry.tickets ?? [];
    expect(`${label} ${entry.key}: ticket lists match the Task, Bug and Feedback segments`, {
      task: tickets.filter((t) => t.typeColumn === "task").length,
      bug: tickets.filter((t) => t.typeColumn === "bug").length,
      feedback: tickets.filter((t) => t.typeColumn === "feedback").length,
      allUnfinished: tickets.every((t) => t.statusColumn === "open" || t.statusColumn === "pending" || t.statusColumn === "active"),
    }, { task: entry.taskCount, bug: entry.bugCount, feedback: entry.feedbackCount, allUnfinished: true });
  }
}

async function main() {
  let computeOpenTaskBugWorkload: OpenWorkloadFn | undefined;
  try {
    ({ computeOpenTaskBugWorkload } = (await import("@/core/domain/workload")) as { computeOpenTaskBugWorkload: OpenWorkloadFn });
  } catch {
    expect("core/domain/workload.ts exports computeOpenTaskBugWorkload", "missing", "present");
  }

  if (computeOpenTaskBugWorkload) {
    const names = members.map((m) => m.name);
    const loaded = computeOpenTaskBugWorkload(workPackages, "assignee", names, statuses);
    expect("Workload page: only unfinished development work, statuses loaded", countsOf(loaded), EXPECTED);
    expect("Workload page: same result before the status list loads (W2)",
      countsOf(computeOpenTaskBugWorkload(workPackages, "assignee", names, null)), EXPECTED);
    expectTicketListsMatch("Workload page", loaded);
    expectTicketListsMatch("Workload page by priority",
      computeOpenTaskBugWorkload(workPackages, "priority" as "assignee", [], statuses));
  }

  // W4: the PM page's chart must follow the same rule.
  const report = computeProjectManagerReport(workPackages, members, statuses, { from: "2026-10-01", to: "2026-12-10" });
  expect("PM page workload: only unfinished development work", countsOf(report.workload), EXPECTED);
  expectTicketListsMatch("PM page", report.workload);

  console.log(failures ? `\nRED: ${failures} check(s) failed` : "\nGREEN: all checks passed");
  process.exit(failures ? 1 : 0);
}

void main();
