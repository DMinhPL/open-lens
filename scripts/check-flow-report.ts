import assert from "node:assert/strict";
import { computeFlowReport } from "@/core/domain/flow-report";
import { computeProjectManagerReport } from "@/core/domain/pm-report";
import { computeCycleTime } from "@/core/domain/stats";
import type { StatusHistoryById, WorkPackage } from "@/core/domain/types";

const wp = (id: number, statusLabel: string, type = "Task", assignee = "A"): WorkPackage => ({ id, subject: `T${id}`, type, status: "In progress", statusLabel, priority: "Normal", project: "P", assignee, author: "A", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-05T00:00:00Z", percentDone: 0 });
const work = [wp(27, "In Progress"), wp(28, "Pending", "Task", "B"), wp(29, "Cancelled"), wp(30, "In Progress", "User Story"), wp(31, "Open")];
const history: StatusHistoryById = new Map([[27, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }]], [28, []], [29, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }]], [31, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }]]]);
const report = computeFlowReport(work, { from: "2026-01-01", to: "2026-01-31" }, history);
assert.equal(report.currentWip, 3);
assert.equal(report.startNotObserved, 1);
assert.equal(report.aging.length + report.startNotObserved, report.currentWip);
assert.equal(report.userStoriesNotCovered, 1);
assert.deepEqual(report.startNotObservedTickets.map((ticket) => ticket.id), [28], "start-not-observed list backs its count");
assert.deepEqual(report.userStoryTickets.map((ticket) => ticket.id), [30], "user story list backs its count");
assert.ok(report.timeInStatus.every((row) => row.tickets.length === row.n), "time-in-status tickets back n");
assert.equal(report.byAssignee[0]?.tickets.length, 2);
console.log("flow report fixtures passed: T27, Pending waiting, cancelled excluded, User Story not covered");

const aging = computeFlowReport([wp(40, "In Progress")], { from: "2026-01-01", to: "2026-01-31" }, new Map([[40, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }, { at: "2026-01-03T00:00:00Z", status: "Resolved" }, { at: "2026-01-04T00:00:00Z", status: "In Progress" }]]]), undefined, { asOf: "2026-01-10T00:00:00Z" });
assert.equal(aging.aging[0]?.stageAgeDays, 6, "reopen must reset current stage age");
assert.equal(aging.aging[0]?.itemAgeDays, 8, "item age uses first observed In Progress");
const status = aging.timeInStatus.find((row) => row.type === "Task" && row.stage === "inProgress");
assert.equal(status?.medianDays, 7, "repeat visits are summed for time in status");
assert.equal(status?.p85Days, 7, "nearest-rank P85 for one sample");
assert.equal(aging.timeInStatus.every((row) => row.stage !== "done"), true, "Done is excluded from residence statistics");
// A stay that ended before the range has no time inside it, so it must not drag P50 towards 0 or inflate n.
const outOfRange = computeFlowReport(
  [wp(42, "Done"), wp(43, "In Progress")],
  { from: "2026-01-01", to: "2026-01-31" },
  new Map([
    [42, [{ at: "2025-12-01T00:00:00Z", status: "In Progress" }, { at: "2025-12-05T00:00:00Z", status: "Done" }]],
    [43, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }]],
  ]),
  undefined,
  { asOf: "2026-01-10T00:00:00Z" },
).timeInStatus.find((row) => row.type === "Task" && row.stage === "inProgress");
assert.equal(outOfRange?.n, 1, "a stay entirely before the range is not sampled");
assert.deepEqual(outOfRange?.tickets.map((ticket) => ticket.id), [43], "only tickets with time in the range are listed");
assert.equal(outOfRange?.medianDays, 8, "median uses the in-range stay only");
assert.equal(computeFlowReport([wp(41, "In Progress")], { from: "2026-01-01", to: "2026-01-31" }, new Map(), undefined, { asOf: "2026-01-10T00:00:00Z" }).aging.length, 0, "unobserved start stays outside WIP");

const t10: WorkPackage = { ...wp(10, "Done"), subject: "T10", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-08T00:00:00Z" };
const t10History: StatusHistoryById = new Map([[10, [
  { at: "2026-01-03T00:00:00Z", status: "In Progress" },
  { at: "2026-01-08T00:00:00Z", status: "Done" },
]]]);
const t10Range = { from: "2026-01-01", to: "2026-01-31" };
const legacyLead = computeCycleTime([t10], t10Range, t10History);
assert.deepEqual(legacyLead.map((point) => [point.id, point.cycleTimeDays]), [[10, 7]], "legacy created-to-completion lead time changed");
const t10Report = computeProjectManagerReport([t10], [], [], t10Range, t10History);
assert.equal(t10Report.leadTime[0]?.cycleTimeDays, 7, "report lead time must remain created-to-completion");
assert.equal(t10Report.cycleTime[0]?.cycleTimeDays, 5, "report cycle time must be first In Progress to completion");
console.log("report path fixture passed: T10 lead=7, cycle=5; legacy lead values unchanged");

const t13: WorkPackage = { ...wp(13, "Done"), subject: "T13", createdAt: "2026-01-01T00:00:00Z" };
const t13History: StatusHistoryById = new Map([[13, [
  { at: "2026-01-02T00:00:00Z", status: "In Progress" },
  { at: "2026-01-05T00:00:00Z", status: "Done" },
  { at: "2026-01-06T00:00:00Z", status: "Reopen" },
  { at: "2026-01-10T00:00:00Z", status: "Done" },
]]]);
const t13Report = computeFlowReport([t13], { from: "2026-01-01", to: "2026-01-31" }, t13History);
const t13Weeks = t13Report.weekly;
assert.equal(t13Weeks.reduce((sum, bucket) => sum + bucket.outflow, 0), 1, "T13 outflow counts once");
assert.match(t13Weeks.find((bucket) => bucket.outflow > 0)?.label ?? "", /2026-01-05/, "T13 outflow uses final completion date");
assert.equal(t13Weeks.reduce((sum, bucket) => sum + bucket.reopened, 0), 1, "T13 reopened distinct count");
assert.equal(t13Weeks.reduce((sum, bucket) => sum + bucket.reopenedEvents, 0), 1, "T13 reopened event count");
// Drill-down lists carry the date of the event that put the ticket there (the dialog shows it next to "Status now").
assert.deepEqual(t13Weeks.flatMap((bucket) => bucket.tickets.reopened.map((ticket) => ticket.eventAt)), ["2026-01-06T00:00:00Z"], "reopened eventAt is the reopen transition");
assert.ok(report.weekly.flatMap((bucket) => bucket.tickets.inflow).every((ticket) => ticket.eventAt === "2026-01-01T00:00:00Z"), "inflow eventAt is createdAt");
assert.ok(t13Weeks.flatMap((bucket) => bucket.tickets.outflow).every((ticket) => typeof ticket.eventAt === "string"), "outflow eventAt is set");
const t27Report = computeFlowReport([wp(27, "In Progress"), wp(28, "Pending")], { from: "2026-01-01", to: "2026-01-31" }, new Map([[27, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }]], [28, [{ at: "2026-01-03T00:00:00Z", status: "In Progress" }]]]));
for (const bucket of t27Report.weekly) { assert.equal(bucket.inflow, bucket.tickets.inflow.length); assert.equal(bucket.outflow, bucket.tickets.outflow.length); assert.equal(bucket.reopened, bucket.tickets.reopened.length); assert.equal(bucket.cancelled, bucket.tickets.cancelled.length); }
console.log("weekly flow fixtures passed: T13 final Done/reopen semantics; T27 drill-down lengths");

const pendingHistory: StatusHistoryById = new Map([[50, [
  { at: "2026-01-01T00:00:00Z", status: "Pending" },
  { at: "2026-01-03T00:00:00Z", status: "In Progress" },
  { at: "2026-01-04T00:00:00Z", status: "Pending" },
  { at: "2026-01-08T00:00:00Z", status: "Done" },
]]]);
const pending = computeFlowReport([wp(50, "Done")], { from: "2026-01-02", to: "2026-01-06" }, pendingHistory, undefined, { asOf: "2026-01-10T00:00:00Z" });
assert.equal(pending.pendingDurations[0]?.pendingDays, 3, "Pending repeat visits are summed and clipped to range");
assert.equal(pending.pendingSummary.find((row) => row.type === "Task")?.n, 1, "Pending summary reports n");
assert.equal(pending.pendingSummary.find((row) => row.type === "Task")?.lowConfidence, true, "small Pending sample is low confidence");
assert.equal(pending.pendingSummary.find((row) => row.type === "Task")?.medianDays, 3, "Pending median uses nearest rank");
const mismatch = computeFlowReport([wp(51, "In Progress")], { from: "2026-01-01", to: "2026-01-03" }, new Map([[51, [{ at: "2026-01-01T00:00:00Z", status: "In Progress" }]]]), undefined, { asOf: "2026-01-04T00:00:00Z" });
assert.ok(mismatch.netMovement.some((point) => point.dataQualityWarning), "CFD/event mismatch surfaces a data-quality warning");
console.log("P2-07/P2-08 fixtures passed: Pending repeat/clipping/nearest-rank and forced reconciliation warning");
