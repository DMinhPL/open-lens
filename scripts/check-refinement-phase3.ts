// Regression checks for dashboard refinement Phase 3 (R6, R7): docs/plans/openlens-refinement-phase-0-audit.md.
import assert from "node:assert/strict";
import { computeFlowReport } from "@/core/domain/flow-report";
import { formatLocalDate } from "@/core/domain/local-time";
import { computeTrend, computeWeeklyThroughput } from "@/core/domain/stats";
import { localWeekBuckets, startOfLocalWeek } from "@/core/domain/week-buckets";
import type { DateRange, StatusHistoryById, WorkPackage } from "@/core/domain/types";

function wp(id: number, type: string, statusLabel: string, updatedAt: string): WorkPackage {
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
    createdAt: "2026-08-01T02:00:00Z",
    updatedAt,
    percentDone: 0,
  };
}

const day = (date: Date) => formatLocalDate(date);

// --- Monday local weeks ---
// 2026-09-22 is a Tuesday. Sunday 23:30 local is still the previous week.
assert.equal(day(startOfLocalWeek(new Date("2026-09-22T03:00:00Z"))), "2026-09-21", "Tuesday → Monday");
assert.equal(day(startOfLocalWeek(new Date("2026-09-27T16:30:00Z"))), "2026-09-21", "Sunday 23:30 local stays in its week");
assert.equal(day(startOfLocalWeek(new Date("2026-09-27T17:00:00Z"))), "2026-09-28", "Monday 00:00 local starts a new week");

const range: DateRange = { from: "2026-09-22", to: "2026-12-22" };
const now = new Date("2026-12-22T05:00:00Z"); // Tuesday 12:00 local
const weeks = localWeekBuckets(range, now);
assert.equal(weeks.length, 14, "22 Sep–22 Dec spans 14 Monday weeks");
assert.equal(day(weeks[0].start), "2026-09-21");
assert.equal(day(weeks[0].from), "2026-09-22", "first week clipped to the range start");
assert.ok(weeks[0].partial && weeks.at(-1)!.partial, "first and current weeks are partial");
assert.ok(weeks.slice(1, -1).every((week) => !week.partial), "whole weeks are not partial");
assert.ok(localWeekBuckets({ from: "2026-09-21", to: "2026-09-27" }, now).every((week) => !week.partial), "a past Mon–Sun range is one whole week");

// Throughput uses exactly the Flow Analytics weeks (C4, decision D4).
const flowWeeks = computeFlowReport([], range, new Map(), undefined, { asOf: now.toISOString() }).weekly;
const throughputWeeks = computeWeeklyThroughput([], range, new Map(), now);
assert.deepEqual(throughputWeeks.map((p) => p.date), flowWeeks.map((w) => w.date), "throughput week starts = Flow Analytics week starts");
assert.deepEqual(throughputWeeks.map((p) => p.partial), flowWeeks.map((w) => w.partial), "partial flags match Flow Analytics");

// --- Throughput counts by verified completion, Monday weeks ---
const history: StatusHistoryById = new Map([
  // Completed Monday 28 Sep 09:00 local, last touched in December.
  [1, [{ at: "2026-09-25T02:00:00Z", status: "In Progress" }, { at: "2026-09-28T02:00:00Z", status: "Done" }]],
  // Completed Sunday 27 Sep 23:00 local → week of 21 Sep.
  [2, [{ at: "2026-09-27T16:00:00Z", status: "Developed" }]],
  // Reopened, then completed again on 6 Oct: the final run counts.
  [3, [{ at: "2026-09-23T02:00:00Z", status: "Done" }, { at: "2026-09-24T02:00:00Z", status: "Reopen" }, { at: "2026-10-06T02:00:00Z", status: "Done" }]],
]);
const tickets = [
  wp(1, "Task", "Done", "2026-12-08T02:00:00Z"),
  wp(2, "Bug", "Developed", "2026-12-08T02:00:00Z"),
  wp(3, "Task", "Done", "2026-12-08T02:00:00Z"),
  wp(4, "User Story", "Done", "2026-12-08T02:00:00Z"), // no history → falls back to updatedAt
  wp(5, "Task", "In Progress", "2026-09-29T02:00:00Z"), // not completed
];
const throughput = computeWeeklyThroughput(tickets, range, history, now);
const byWeek = Object.fromEntries(throughput.map((p) => [day(new Date(p.date)), p.completedCount]));
assert.equal(byWeek["2026-09-21"], 1, "Sunday-night completion in the week of 21 Sep");
assert.equal(byWeek["2026-09-28"], 1, "Monday completion in the week of 28 Sep");
assert.equal(byWeek["2026-10-05"], 1, "reopened ticket counts in its final completion week");
assert.equal(throughput.reduce((sum, p) => sum + p.completedCount, 0), 3, "User Story and unfinished work excluded");

// --- R6: Trend dated by verified completion, all types, partial flags ---
const trendWithHistory = computeTrend(tickets, range, history, now);
const trendNoHistory = computeTrend(tickets, range, new Map(), now);
const weekOf = (points: typeof trendWithHistory, date: string) => points.find((p) => day(new Date(p.periodStart)) === date)?.completed ?? 0;
assert.equal(weekOf(trendNoHistory, "2026-12-07"), 4, "without history every completion lands on its last update (old behaviour)");
assert.equal(weekOf(trendWithHistory, "2026-12-07"), 1, "with history only the User Story (no history) stays on its update date");
assert.equal(weekOf(trendWithHistory, "2026-09-21") + weekOf(trendWithHistory, "2026-09-28") + weekOf(trendWithHistory, "2026-10-05"), 3, "history completions move to their real weeks");
assert.equal(trendWithHistory.reduce((sum, p) => sum + p.completed, 0), 4, "trend keeps all types (User Story included)");
assert.ok(trendWithHistory[0].partial && trendWithHistory.at(-1)!.partial, "trend edge buckets flagged partial");
assert.ok(trendWithHistory.slice(1, -1).every((p) => !p.partial), "whole trend buckets not partial");

console.log("GREEN: refinement phase 3 checks passed");
