import assert from "node:assert/strict";
import { computeAllTypeRemaining, computePriorityLoad, computeWorkloadExtensions } from "../core/domain/workload-report";
import { computeFlowReport } from "../core/domain/flow-report";
import type { StatusHistoryById } from "../core/domain/types";
import type { WorkPackage } from "../core/domain/types";

const wp = (id: number, type: string, status: string, assignee = ""): WorkPackage => ({ id, subject: `${type} ${id}`, type, status: status as WorkPackage["status"], statusLabel: status, priority: "Normal", project: "Fixture", assignee, author: "", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-02T00:00:00Z", percentDone: 0 });
const report = computeAllTypeRemaining([wp(1, "Task", "Open", "A"), wp(2, "Bug", "Pending", "A"), wp(3, "User Story", "In Review", "B"), wp(4, "Task", "Done", "A"), wp(5, "Epic", "Open", "B"), wp(6, "Task", "Mystery", "A")], []);
assert.equal(report.total, 3);
assert.deepEqual(report.byType.map((x) => [x.key, x.count]), [["Bug", 1], ["Task", 1], ["User Story", 1]]);
assert.equal(report.byAssignee.find((x) => x.key === "A")?.count, 2);
assert.equal(report.otherTypes.count, 1);
assert.equal(report.unmappedStatuses.count, 1);
assert.equal(report.byType.reduce((n, x) => n + x.tickets.length, 0), report.total);
console.log("GREEN: workload report checks passed");

const dated = (id: number, type: string, status: string, assignee: string, priority: string, deadline?: string): WorkPackage => ({ ...wp(id, type, status, assignee), priority: priority as WorkPackage["priority"], priorityLabel: priority, dueDate: deadline });
const asOf = "2026-01-10T00:00:00Z";
const agingInput = [dated(10, "Task", "In Progress", "A", "High", "2026-01-01"), dated(11, "Bug", "Pending", "B", "No priority", "2026-01-20"), dated(12, "Task", "Resolved", "C", "Low", "2025-12-01"), dated(13, "Task", "Open", "D", "Normal")];
const agingHistory: StatusHistoryById = new Map([[10, [{ at: "2026-01-01T00:00:00Z", status: "In Progress" }]], [11, [{ at: "2026-01-08T00:00:00Z", status: "In Progress" }]], [12, [{ at: "2026-01-01T00:00:00Z", status: "In Progress" }]]]);
const agingFlow = computeFlowReport(agingInput, { from: "2026-01-01", to: "2026-01-31" }, agingHistory, undefined, { asOf });
const extensions = computeWorkloadExtensions(agingInput, [], agingFlow);
assert.equal(extensions.agingByMember.reduce((sum, row) => sum + row.overdueCount, 0), 1, "QC past deadline excluded from overdue");
assert.equal(extensions.agingByMember.reduce((sum, row) => sum + row.underSeven + row.sevenToFourteen + row.fourteenOrMore, 0), agingFlow.aging.length, "aging buckets reconcile");
assert.equal(computePriorityLoad(agingInput, [], asOf).reduce((sum, row) => sum + row.count, 0), 4, "priority load keeps unfinished mapped population");
assert.ok(computePriorityLoad(agingInput, [], asOf).some((row) => row.deadlineBucket === "noDeadline"), "no deadline bucket explicit");
console.log("GREEN: aging/overdue and priority-load fixtures passed");

const unassignedInput = [
  dated(20, "Task", "Open", "", "Normal", "2026-01-20"),
  dated(21, "Task", "In Progress", "", "Normal"),
  dated(22, "Task", "Open", "", "Normal"),
  dated(23, "Task", "Pending", "", "Normal"),
];
const unassignedFlow = computeFlowReport(unassignedInput, { from: "2026-01-01", to: "2026-01-31" }, new Map(), undefined, { asOf });
const extended = computeWorkloadExtensions(unassignedInput, [], unassignedFlow);
assert.deepEqual([extended.unassigned.committed.count, extended.unassigned.plannedBacklog.count, extended.unassigned.other.count], [2, 1, 1]);
assert.equal(extended.unassigned.total, 4);

const estimated = [
  { ...dated(30, "Task", "Open", "A", "Normal"), estimatedHours: 8, spentHours: 10 },
  { ...dated(31, "Bug", "Open", "A", "Normal"), estimatedHours: 6, remainingHours: 2 },
  { ...dated(32, "Task", "Open", "A", "Normal"), estimatedHours: 4, parentId: 34 },
  { ...dated(33, "Task", "Open", "A", "Normal"), estimatedHours: 12, parentId: 34 },
  { ...dated(34, "Task", "Open", "A", "Normal"), estimatedHours: 16 },
];
const estimateFlow = computeFlowReport(estimated, { from: "2026-01-01", to: "2026-01-31" }, new Map(), undefined, { asOf });
const estimateReport = computeWorkloadExtensions(estimated, [], estimateFlow);
assert.equal(estimateReport.estimateCoverage.known, 4);
assert.equal(estimateReport.remainingEffort.knownCount, 1);
assert.equal(estimateReport.remainingEffort.knownHours, 2);
assert.equal(estimateReport.estimateCoverage.byType.find((row) => row.type === "Task")?.eligible, 3);
console.log("GREEN: unassigned and estimate fixtures passed");
