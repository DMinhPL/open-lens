import assert from "node:assert/strict";
import { computeBurnup, computeCumulativeFlow } from "@/core/domain/stats";
import { flowStageOn } from "@/core/domain/flow";
import { computeProjectManagerReport } from "@/core/domain/pm-report";
import type { DateRange, StatusHistoryById, WorkPackage } from "@/core/domain/types";

const range: DateRange = { from: "2024-01-01", to: "2024-01-08" };
const wp = (id: number, createdAt = "2024-01-01T09:00:00Z"): WorkPackage => ({ id, subject: `WP ${id}`, type: "Task", status: "In progress", statusLabel: "In Progress", priority: "Normal", project: "fixture", assignee: "A", author: "A", createdAt, updatedAt: createdAt, percentDone: 0 });
const day = (date: string) => new Date(`${date}T23:59:59.999Z`);
const history = (entries: StatusHistoryById): StatusHistoryById => entries;

assert.equal(flowStageOn(wp(1), day("2024-01-01"), history(new Map([[1, [{ at: "2024-01-02T10:00:00Z", status: "In Progress" }]]]))), "unknown", "unknown before first observation");
assert.equal(flowStageOn(wp(2, "2024-01-04T10:00:00Z"), day("2024-01-03"), new Map()), null, "created mid-range is absent before creation");
assert.equal(flowStageOn(wp(3), day("2024-01-03"), history(new Map([[3, [{ at: "2024-01-02T10:00:00Z", status: "Cancelled" }]]]))), null, "cancelled leaves on transition date");
assert.equal(flowStageOn(wp(4), day("2024-01-04"), history(new Map([[4, [
  { at: "2024-01-01T10:00:00Z", status: "Resolved" },
  { at: "2024-01-02T10:00:00Z", status: "Reopen" },
  { at: "2024-01-03T10:00:00Z", status: "In Progress" },
]]]))), "inProgress", "reopen follows observed transitions");
assert.equal(flowStageOn(wp(5), day("2024-01-04"), history(new Map([[5, [
  { at: "2024-01-01T10:00:00Z", status: "Done" },
  { at: "2024-01-02T10:00:00Z", status: "Resolved" },
]]]))), "qc", "done to QC re-check follows observed transitions");
assert.equal(flowStageOn({ ...wp(6), status: "Closed", statusLabel: "Closed", closedAt: "2024-01-02T10:00:00Z" }, day("2024-01-03"), new Map()), "done", "missing history uses today's fallback");

const packages = [wp(1), wp(3), wp(4), wp(5)];
const observed = new Map<number, readonly { at: string; status: string }[]>([
  [1, [{ at: "2024-01-02T10:00:00Z", status: "In Progress" }]],
  [3, [{ at: "2024-01-02T10:00:00Z", status: "Cancelled" }]],
  [4, [{ at: "2024-01-01T10:00:00Z", status: "Resolved" }, { at: "2024-01-02T10:00:00Z", status: "Reopen" }, { at: "2024-01-03T10:00:00Z", status: "In Progress" }]],
  [5, [{ at: "2024-01-01T10:00:00Z", status: "Done" }, { at: "2024-01-02T10:00:00Z", status: "Resolved" }]],
]);
const burnup = computeBurnup(packages, range, observed);
const cfd = computeCumulativeFlow(packages, range, observed);
assert.ok(burnup.every((point, index) => point.completed === cfd[index].done), "Burnup completed equals CFD Done");
assert.ok(burnup.every((point, index) => point.total === Object.entries(cfd[index]).filter(([key]) => key !== "label" && key !== "date").reduce((sum, [, count]) => sum + Number(count), 0)), "Burnup total equals CFD band sum");
assert.equal(flowStageOn(wp(7), day("2024-01-01"), new Map()), "inProgress", "without history remains fallback and is not covered by report coverage");
const unchanged = { ...wp(8), updatedAt: "2023-12-01T00:00:00Z", statusLabel: "In progress" };
for (const date of ["2024-01-01", "2024-01-02", "2024-01-03"]) assert.equal(flowStageOn(unchanged, day(date), new Map()), "inProgress", "covered-unchanged fixture follows current status every day");
assert.equal(flowStageOn(unchanged, day("2024-01-04"), new Map()), "inProgress", "fallback stage remains current-status based");
const partialReport = computeProjectManagerReport(packages, [], [], range, observed, { total: 4, loaded: 3, cached: 0, empty: 0, denied: 0, failed: 0, aborted: 1 });
assert.equal(partialReport.flowHistory.terminal, "partial", "aborted history is terminal partial");
assert.equal(partialReport.flowHistory.aborted, 1, "aborted coverage is exposed");
const failedReport = computeProjectManagerReport(packages, [], [], range, observed, { total: 4, loaded: 3, cached: 0, empty: 0, denied: 0, failed: 1, aborted: 0 });
assert.equal(failedReport.flowHistory.terminal, "error", "failed history is terminal error");
const unsupportedReport = computeProjectManagerReport(packages, [], [], range, new Map(), { total: 4, loaded: 0, cached: 0, empty: 0, denied: 0, failed: 0, aborted: 0 });
assert.equal(unsupportedReport.flowHistory.unsupported, 4, "unsupported history coverage is exposed");

function assertCoveragePartition(
  report: ReturnType<typeof computeProjectManagerReport>,
  expected: { total: number; complete: number; empty: number; denied: number; failed: number; aborted: number; notAttempted: number },
) {
  const coverage = report.flowHistory;
  assert.deepEqual(
    {
      total: coverage.total,
      complete: coverage.complete,
      empty: coverage.empty,
      denied: coverage.denied,
      failed: coverage.failed,
      aborted: coverage.aborted,
      notAttempted: coverage.partial,
    },
    expected,
    "flow history buckets partition total without double counting",
  );
  assert.equal(
    coverage.complete + coverage.empty + coverage.denied + coverage.failed + coverage.aborted + coverage.partial,
    coverage.total,
    "flow history partition sums to total",
  );
  assert.ok(Object.values(coverage).every((value) => typeof value !== "number" || value >= 0), "flow counts are non-negative");
}

assertCoveragePartition(
  computeProjectManagerReport(packages, [], [], range, observed, { total: 4, loaded: 4, cached: 4, empty: 1, denied: 0, failed: 0, aborted: 0 }),
  { total: 4, complete: 3, empty: 1, denied: 0, failed: 0, aborted: 0, notAttempted: 0 },
);
assertCoveragePartition(
  computeProjectManagerReport(packages, [], [], range, new Map([[1, []], [3, []], [4, []]]), { total: 4, loaded: 3, cached: 0, empty: 3, denied: 1, failed: 0, aborted: 0 }),
  { total: 4, complete: 0, empty: 3, denied: 1, failed: 0, aborted: 0, notAttempted: 0 },
);
assertCoveragePartition(
  computeProjectManagerReport(packages, [], [], range, new Map([[1, []], [3, []], [4, []]]), { total: 4, loaded: 3, cached: 0, empty: 0, denied: 0, failed: 1, aborted: 0 }),
  { total: 4, complete: 3, empty: 0, denied: 0, failed: 1, aborted: 0, notAttempted: 0 },
);
assertCoveragePartition(
  computeProjectManagerReport(packages, [], [], range, new Map([[1, []], [3, []], [4, []]]), { total: 4, loaded: 3, cached: 0, empty: 0, denied: 0, failed: 0, aborted: 1 }),
  { total: 4, complete: 3, empty: 0, denied: 0, failed: 0, aborted: 1, notAttempted: 0 },
);
assertCoveragePartition(
  computeProjectManagerReport(packages, [], [], range, new Map([[1, []], [3, []]]), { total: 4, loaded: 2, cached: 0, empty: 2, denied: 0, failed: 0, aborted: 0 }),
  { total: 4, complete: 0, empty: 2, denied: 0, failed: 0, aborted: 0, notAttempted: 2 },
);

console.log("GREEN: all flow metric checks passed");
