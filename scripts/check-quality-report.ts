import assert from "node:assert/strict";
import { computeFlowReport } from "@/core/domain/flow-report";
import { computeQualityReport } from "@/core/domain/quality-report";
import type { StatusHistoryById, WorkPackage } from "@/core/domain/types";
import type { NormalizedEvent } from "@/core/domain/normalized-event";

const wp = (id: number, statusLabel: string, createdAt: string, priorityLabel?: string): WorkPackage => ({ id, subject: `B${id}`, type: "Bug", status: "In progress", statusLabel, priority: "Normal", priorityLabel, project: "P", assignee: "A", author: "A", createdAt, updatedAt: createdAt, percentDone: 0 });
const work = [
  wp(1, "Open", "2026-01-04T16:59:00Z", "High"),
  wp(2, "In Progress", "2026-01-04T17:00:00Z", ""),
  wp(3, "Done", "2026-01-06T00:00:00Z", "Low"),
  wp(4, "Cancelled", "2026-01-06T00:00:00Z", "High"),
  wp(5, "In Progress", "2026-01-07T00:00:00Z", "High"),
];
const history: StatusHistoryById = new Map([[5, [{ at: "2026-01-02T00:00:00Z", status: "Done" }, { at: "2026-01-07T00:00:00Z", status: "In Progress" }]]]);
const range = { from: "2026-01-04", to: "2026-01-11" };
const flow = computeFlowReport(work, range, history);
const quality = computeQualityReport(work, range, history);
const flowBugInflow = flow.weekly.map((bucket) => bucket.tickets.inflow.filter((ticket) => ticket.type === "Bug").map((ticket) => ticket.id));
assert.deepEqual(quality.bugInflow.map((bucket) => bucket.tickets.map((ticket) => ticket.id)), flowBugInflow, "quality Bug inflow must equal flow Bug subset");
assert.equal(quality.bugInflow.reduce((sum, bucket) => sum + bucket.count, 0), 5);
assert.deepEqual(quality.bugBacklog.map((bucket) => [bucket.key, bucket.count]), [["High", 2], ["No priority", 1]]);
assert.equal(quality.bugBacklog.reduce((sum, bucket) => sum + bucket.count, 0), quality.unfinishedBugCount);
for (const bucket of quality.bugBacklog) assert.equal(bucket.tickets.length, bucket.count);
assert.equal(quality.bugInflow[0]?.count, 1, "before local Monday boundary");
assert.equal(quality.bugInflow[1]?.count, 4, "after local Monday boundary");
console.log("quality report fixtures passed: flow parity, local-week boundary, cancelled/completed/reopened, no priority, drill-down counts");

const advancedWork = [
  wp(6, "Done", "2026-01-04T00:00:00Z", "High"),
  { ...wp(7, "In Progress", "2026-01-04T00:00:00Z"), type: "Task" },
  { ...wp(8, "In Reviewed", "2026-01-04T00:00:00Z"), type: "Task" },
  { ...wp(9, "Reopen", "2026-01-04T00:00:00Z"), type: "Task" },
];
const advancedHistory: StatusHistoryById = new Map([
  [6, [{ at: "2026-01-04T00:00:00Z", status: "In Progress" }, { at: "2026-01-06T00:00:00Z", status: "Done" }]],
]);
const actor = { state: "known" as const, id: 10, name: "Reviewer", href: "/users/10" };
const event = (wpId: number, activityId: number, at: string, before: string, after: string): NormalizedEvent => ({ activityId, version: activityId, wpId, occurredAt: at, kind: "status", before, after, actor, provenance: { source: "activity-raw-text", mappingVersion: "fixture" } });
const normalized = new Map<number, readonly NormalizedEvent[]>([
  [6, [event(6, 1, "2026-01-04T00:00:00Z", "Open", "In Progress"), event(6, 2, "2026-01-06T00:00:00Z", "In Progress", "Done")]],
  [7, [event(7, 3, "2026-01-04T00:00:00Z", "Open", "In Review"), event(7, 4, "2026-01-05T00:00:00Z", "In Review", "In Progress"), event(7, 5, "2026-01-06T00:00:00Z", "In Progress", "In Review"), event(7, 6, "2026-01-07T00:00:00Z", "In Review", "Pending" )]],
  [8, [event(8, 7, "2026-01-04T00:00:00Z", "Developed", "In Reviewed")]],
  [9, [event(9, 8, "2026-01-04T00:00:00Z", "Done", "Reopen")]],
]);
const advanced = computeQualityReport(advancedWork, range, advancedHistory, undefined, normalized);
assert.equal(advanced.resolvedBugCount, 1, "resolved Bugs use final history completion");
assert.equal(advanced.resolutionLeadTime.n, 1);
assert.equal(advanced.cycleTime.n, 1);
assert.equal(advanced.rework.cohortCount, 2, "C5 item remains in QC-entry cohort but is not a return");
assert.equal(advanced.rework.returnedItemCount, 1, "twice-returned item counts once");
assert.equal(advanced.rework.returnEventCount, 2, "twice-returned item counts twice in frequency");
assert.equal(advanced.rework.items[0]?.returnEvents[0]?.actor?.state, "known");
assert.equal(advanced.rework.items[0]?.returnEvents[0]?.owner, "A");
console.log("quality report advanced fixtures passed: resolution lead/cycle metrics, T14/T15/T21/C5 and reopen boundaries");

const preQcWork = [{ ...wp(10, "In Progress", "2026-01-04T00:00:00Z"), type: "Task" }];
const preQcEvents = new Map<number, readonly NormalizedEvent[]>([[10, [
  event(10, 10, "2026-01-04T00:00:00Z", "Pending", "Open"),
  event(10, 11, "2026-01-05T00:00:00Z", "Open", "In Review"),
  event(10, 12, "2026-01-06T00:00:00Z", "In Review", "In Progress"),
]]]);
const preQc = computeQualityReport(preQcWork, range, new Map(), undefined, preQcEvents);
assert.equal(preQc.rework.cohortCount, 1);
assert.equal(preQc.rework.returnEventCount, 1, "pending-to-backlog before QC is excluded; QC return is counted");
assert.equal(preQc.rework.items[0]?.returnEvents[0]?.from, "In Review");
console.log("quality report pre-QC return fixture passed");

const qcRange = { from: "2026-02-01", to: "2026-02-20" };
const qcWork = Array.from({ length: 10 }, (_, index) => ({ ...wp(100 + index, index < 8 ? "Done" : "In Progress", "2026-01-01T00:00:00Z"), type: index % 2 ? "Task" : "Bug" }));
const qcEvents = new Map<number, readonly NormalizedEvent[]>();
for (const item of qcWork) {
  const pass = item.id < 108;
  qcEvents.set(item.id, [event(item.id, item.id, "2026-02-02T00:00:00Z", "In Progress", "In Reviewed"), event(item.id, item.id + 1000, pass ? "2026-02-03T00:00:00Z" : "2026-02-04T00:00:00Z", "In Reviewed", pass ? "Done" : "In Progress")]);
}
const qcReport = computeQualityReport(qcWork, qcRange, new Map(), undefined, qcEvents);
assert.deepEqual([qcReport.firstPass.byType.find((row) => row.type === "Total")?.passCount, qcReport.firstPass.byType.find((row) => row.type === "Total")?.returnCount, qcReport.firstPass.byType.find((row) => row.type === "Total")?.passRatePercent, qcReport.firstPass.byType.find((row) => row.type === "Total")?.returnRatePercent], [8, 2, 80, 20], "T16 first-pass rates");
const unknownWork = [{ ...wp(128, "Mystery", "2026-01-01T00:00:00Z"), type: "Task" }];
const unknownReport = computeQualityReport(unknownWork, qcRange, new Map(), undefined, new Map([[128, [event(128, 128, "2026-02-02T00:00:00Z", "In Progress", "In Reviewed"), event(128, 129, "2026-02-03T00:00:00Z", "In Reviewed", "Mystery")]]]));
assert.equal(unknownReport.firstPass.byType.find((row) => row.type === "Total")?.decidedCount, 0, "T28 unknown status is not a decision");
assert.ok(unknownReport.firstPass.diagnostics.length >= 1, "T28 emits a diagnostic");
const emptyReport = computeQualityReport([{ ...wp(129, "In Progress", "2026-01-01T00:00:00Z"), type: "Bug" }], qcRange, new Map(), undefined, new Map());
assert.equal(emptyReport.firstPass.byType.find((row) => row.type === "Total")?.passRatePercent, null, "T17 no decisions is unavailable");
console.log("quality report first-pass fixtures passed: T16, T17, T28");

const reopenRange = { from: "2026-03-01", to: "2026-04-01" };
const reopenWork = [1, 2, 3, 4].map((id) => ({ ...wp(200 + id, "Done", "2026-01-01T00:00:00Z"), type: "Task" }));
const reopenEvents = new Map<number, readonly NormalizedEvent[]>([
  [201, [event(201, 1, "2026-03-01T00:00:00Z", "In Progress", "Done"), event(201, 2, "2026-03-05T00:00:00Z", "Done", "Reopen"), event(201, 3, "2026-03-06T00:00:00Z", "Reopen", "Done")]],
  [202, [event(202, 4, "2026-03-01T00:00:00Z", "In Progress", "Done"), event(202, 5, "2026-03-14T00:00:00Z", "Done", "Reopen")]],
  [203, [event(203, 6, "2026-03-01T00:00:00Z", "In Progress", "Done"), event(203, 7, "2026-03-16T00:00:00Z", "Done", "Reopen")]],
  [204, [event(204, 8, "2026-03-25T00:00:00Z", "In Progress", "Done")]],
]);
const reopenReport = computeQualityReport(reopenWork, reopenRange, new Map(), undefined, reopenEvents).reopen;
assert.equal(reopenReport.reopenedCount, 2, "T13 and day-13 reopen count once");
assert.equal(reopenReport.matureCount, 3, "day-15 completion is mature while day-13 is still in window");
assert.equal(reopenReport.immatureCount, 1, "T30 immature completion excluded");
console.log("quality report reopen fixtures passed: T13, T30 and 14-day boundary");

const feedbackWork = [
  { ...wp(300, "Done", "2026-02-02T00:00:00Z"), type: "Feedback" },
  { ...wp(301, "In Progress", "2026-02-02T00:00:00Z"), type: "Feedback" },
  { ...wp(302, "Done", "2026-02-02T00:00:00Z"), type: "Bug" },
];
const feedbackEvents = new Map<number, readonly NormalizedEvent[]>([
  [300, [event(300, 1, "2026-02-03T00:00:00Z", "In Progress", "In Reviewed"), event(300, 2, "2026-02-04T00:00:00Z", "In Reviewed", "Done")]],
  [301, [event(301, 3, "2026-02-03T00:00:00Z", "In Progress", "In Reviewed"), event(301, 4, "2026-02-04T00:00:00Z", "In Reviewed", "In Progress")]],
  [302, [event(302, 5, "2026-02-03T00:00:00Z", "In Progress", "In Reviewed"), event(302, 6, "2026-02-04T00:00:00Z", "In Reviewed", "Done")]],
]);
const feedbackReport = computeQualityReport(feedbackWork, qcRange, new Map(), undefined, feedbackEvents);
assert.deepEqual(feedbackReport.firstPass.byType.map((row) => row.type), ["Task", "Bug", "Feedback", "Total"], "Feedback has its own first-pass row");
const feedbackRow = feedbackReport.firstPass.byType.find((row) => row.type === "Feedback");
assert.deepEqual([feedbackRow?.passCount, feedbackRow?.returnCount], [1, 1], "Feedback decisions counted in its own row");
assert.equal(feedbackReport.firstPass.byType.find((row) => row.type === "Total")?.decidedCount, 3, "Total includes Feedback");
assert.equal(feedbackReport.bugInflow.reduce((sum, bucket) => sum + bucket.count, 0), 1, "Bug-only inflow excludes Feedback");
const feedbackFlow = computeFlowReport(feedbackWork, qcRange, new Map());
const flowInflowIds = feedbackFlow.weekly.flatMap((bucket) => bucket.tickets.inflow.map((ticket) => ticket.id));
assert.ok(flowInflowIds.includes(300) && flowInflowIds.includes(301), "flow inflow includes Feedback");
assert.ok(feedbackFlow.weekly.flatMap((bucket) => bucket.tickets.inflow).filter((ticket) => ticket.id === 300).every((ticket) => ticket.typeColumn === "feedback"), "Feedback tickets carry the feedback column");
console.log("quality/flow Feedback fixtures passed: own first-pass row, totals, Bug-only metrics unchanged, flow inflow");
