// Regression checks for dashboard refinement Phase 4 (R9, R10): docs/plans/openlens-refinement-phase-0-audit.md.
import assert from "node:assert/strict";
import { computeProjectManagerReport } from "@/core/domain/pm-report";
import { nearestRankPercentile } from "@/core/domain/percentile";
import { computeLeadTime, computeLifecycleCycleTime, countEstimatedCompletions } from "@/core/domain/stats";
import type { DateRange, HistoryCoverage, StatusHistoryById, WorkPackage } from "@/core/domain/types";

function wp(id: number, type: string, statusLabel: string, createdAt: string, updatedAt: string): WorkPackage {
  return {
    id,
    subject: `Fixture ${id}`,
    type,
    status: statusLabel as WorkPackage["status"],
    statusLabel,
    priority: "Normal",
    project: "fixture",
    assignee: "A",
    author: "A",
    createdAt,
    updatedAt,
    percentDone: 0,
  };
}

const range: DateRange = { from: "2026-10-01", to: "2026-10-31" };
const tickets = [
  wp(1, "Task", "Done", "2026-10-01T02:00:00Z", "2026-10-20T02:00:00Z"), // verified: started 3 Oct, done 10 Oct
  wp(2, "Bug", "Confirmed", "2026-10-02T02:00:00Z", "2026-10-15T02:00:00Z"), // no history → estimated completion
  wp(3, "Task", "Done", "2026-10-12T02:00:00Z", "2026-10-12T02:00:00Z"), // history says done before creation
  wp(4, "Task", "Developed", "2026-10-01T02:00:00Z", "2026-10-09T02:00:00Z"), // verified, never In Progress
  wp(5, "User Story", "Done", "2026-10-01T02:00:00Z", "2026-10-05T02:00:00Z"), // not Task/Bug
  wp(6, "Task", "Done", "2026-08-01T02:00:00Z", "2026-08-05T02:00:00Z"), // estimated, outside the range
  wp(7, "Task", "In Progress", "2026-10-01T02:00:00Z", "2026-10-05T02:00:00Z"), // not completed
];
const history: StatusHistoryById = new Map([
  [1, [{ at: "2026-10-01T02:00:00Z", status: "Open" }, { at: "2026-10-03T02:00:00Z", status: "In Progress" }, { at: "2026-10-10T02:00:00Z", status: "Done" }]],
  [3, [{ at: "2026-10-05T02:00:00Z", status: "In Progress" }, { at: "2026-10-08T02:00:00Z", status: "Done" }]],
  [4, [{ at: "2026-10-01T02:00:00Z", status: "Open" }, { at: "2026-10-04T02:00:00Z", status: "Developed" }]],
  [5, [{ at: "2026-10-05T02:00:00Z", status: "Done" }]],
]);

// --- R10 / D6: lead time keeps verified completions only, and says what it left out ---
const lead = computeLeadTime(tickets, range, history);
assert.deepEqual(lead.points.map((p) => [p.id, p.cycleTimeDays]), [[4, 3], [1, 9]], "lead = creation → verified completion, Task/Bug in range");
assert.deepEqual(lead.exclusions, { estimatedCompletion: 1, negativeDuration: 1 }, "estimated (#2) and negative (#3) lead times are excluded and counted");

// --- R9 / L1, L4: cycle-time exclusions split by reason ---
const cycle = computeLifecycleCycleTime(tickets, range, history);
// #3 was created after it finished (negative lead) but its In Progress → Done span is a valid 3 days.
assert.deepEqual(cycle.points.map((p) => [p.id, p.cycleTimeDays]), [[3, 3], [1, 7]], "cycle = first In Progress → final completion");
assert.deepEqual(cycle.exclusions, { noObservedStart: 1, estimatedCompletion: 1, negativeDuration: 0 }, "each exclusion has its own reason");
assert.equal(cycle.excludedCount, 2, "excludedCount stays the total of the reasons");

// --- R9 / C5: estimated-completion label counts Task/Bug completed in the range only ---
assert.equal(countEstimatedCompletions(tickets, range, history), 1, "only #2: #5 is a User Story, #6 is outside the range");

// --- R9 / C6: history coverage is about Task/Bug only ---
const storyFailed: HistoryCoverage = {
  total: 7, loaded: 4, cached: 0, empty: 0, denied: 0, failed: 1, aborted: 0,
  taskBug: { empty: 0, denied: 0, failed: 0, aborted: 0 },
};
// All Task/Bug histories present; the one failure was a User Story.
const fullHistory: StatusHistoryById = new Map([...history, [2, []], [6, []], [7, []]]);
const report = computeProjectManagerReport(tickets, [], [], range, fullHistory, storyFailed);
assert.equal(report.flowHistory.failed, 0, "a User Story failure is not a Task/Bug failure");
assert.notEqual(report.flowHistory.terminal, "error", "Task/Bug charts are not marked failed by a User Story");
const taskFailed = computeProjectManagerReport(tickets, [], [], range, fullHistory, { ...storyFailed, taskBug: { empty: 0, denied: 0, failed: 1, aborted: 0 } });
assert.equal(taskFailed.flowHistory.terminal, "error", "a Task/Bug failure still marks the charts failed");
const legacy = computeProjectManagerReport(tickets, [], [], range, fullHistory, { ...storyFailed, taskBug: undefined });
assert.equal(legacy.flowHistory.failed, 1, "without Task/Bug counts the all-type counts are used, as before");

assert.equal(report.leadTime.length, 2, "PM report uses the verified lead time");
assert.deepEqual(report.leadTimeExclusions, { estimatedCompletion: 1, negativeDuration: 1 }, "an empty history still leaves #2's completion estimated");
assert.deepEqual(report.cycleTimeExclusions, { noObservedStart: 1, estimatedCompletion: 1, negativeDuration: 0 }, "PM report carries the cycle-time reasons");
assert.equal(report.completionFallbackCount, 1, "PM report label counts Task/Bug estimated completions in range");

// --- Shared percentile rule ---
assert.equal(nearestRankPercentile([], 0.5), null);
assert.equal(nearestRankPercentile([5, 1, 3], 0.5), 3);
assert.equal(nearestRankPercentile([1, 2, 3, 4], 0.5), 2, "lower of the two middle values");
assert.equal(nearestRankPercentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.85), 9);

console.log("GREEN: refinement phase 4 checks passed");
