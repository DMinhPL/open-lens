import assert from "node:assert/strict";
import { computeDailyReport } from "@/core/domain/daily-report";
import { computeOpenTaskBugWorkload } from "@/core/domain/workload";
import { computeMemberWorkload } from "@/core/domain/pm-stats";
import type { WorkPackage } from "@/core/domain/types";
import type { NormalizedEvent } from "@/core/domain/normalized-event";

const base = (id: number, createdAt: string, dueDate: string, type = "Task"): WorkPackage => ({ id, subject: `Ticket ${id}`, type, status: "In progress", statusLabel: "In Progress", priority: "Normal", project: "Demo", assignee: "A", author: "A", createdAt, updatedAt: createdAt, dueDate, percentDone: 0 });
const report = computeDailyReport([
  base(1, "2026-12-16T16:59:59.000Z", "2026-12-17"),
  base(2, "2026-12-16T17:00:00.000Z", "2026-12-18"),
  base(3, "2026-12-17T01:00:00.000Z", "2026-12-16"),
  base(4, "2026-12-17T01:00:00.000Z", "2026-12-17", "User Story"),
], [], [], "2026-12-17", null, new Date("2026-12-17T03:00:00.000Z"));
const fixture = [
  base(1, "2026-12-16T16:59:59.000Z", "2026-12-17"),
  base(2, "2026-12-16T17:00:00.000Z", "2026-12-18"),
  base(3, "2026-12-17T01:00:00.000Z", "2026-12-16"),
];
const workload = computeOpenTaskBugWorkload(fixture, "assignee", ["A"], []);
// computeMemberWorkload's public contract predates the daily report's explicit as-of clock.
// Pin Date only around this fixture-side reconciliation so the production signature stays unchanged.
const asOf = new Date("2026-12-17T03:00:00.000Z");
const RealDate = Date;
class PinnedDate extends RealDate {
  constructor(...args: [] | [string] | [number]) { super(args.length === 0 ? asOf.getTime() : args[0]); }
  static now(): number { return asOf.getTime(); }
}
let team;
try {
  globalThis.Date = PinnedDate as DateConstructor;
  team = computeMemberWorkload(fixture, [{ id: 1, name: "A" }], []);
} finally {
  globalThis.Date = RealDate;
}
assert.equal(report.kpis.remainingDevelopment.value, workload.reduce((sum, row) => sum + row.taskCount + row.bugCount, 0), "Daily remaining development reconciles with Workload");
assert.equal(report.kpis.developmentOverdue.value, team.reduce((sum, row) => sum + row.overdueCount, 0), "Daily overdue reconciles with Team breakdown");
assert.equal(report.kpis.createdToday.value, 3);
assert.equal(report.kpis.dueToday.value, 1);
assert.equal(report.kpis.dueTomorrow.value, 1);
assert.equal(report.kpis.developmentOverdue.value, 1);
assert.equal(report.kpis.acceptedToday.value, null);
assert.equal(report.kpis.remainingDevelopment.value, report.kpis.remainingDevelopment.tickets.length);

const actor = { state: "known" as const, id: 42, name: "History Actor", href: "/users/42" };
const event = (activityId: number, occurredAt: string, before: string, after: string, wpId: number): NormalizedEvent => ({
  activityId, version: activityId, wpId, occurredAt, kind: "status", before, after, actor,
  provenance: { source: "activity-raw-text", mappingVersion: "fixture" },
});
const eventWp = (id: number, assignee: string, createdAt: string) => ({ ...base(id, createdAt, "2026-12-17"), assignee });
const eventWork = [
  eventWp(10, "A", "2026-12-01T00:00:00Z"),
  eventWp(11, "A", "2026-12-01T00:00:00Z"),
  eventWp(12, "A", "2026-12-01T00:00:00Z"),
  eventWp(13, "B", "2026-12-01T00:00:00Z"),
];
const normalized = new Map<number, readonly NormalizedEvent[]>([
  [10, [
    event(9, "2026-12-16T17:00:00Z", "New", "In Progress", 10),
    event(10, "2026-12-16T18:00:00Z", "Developed", "In Progress", 10),
    event(10, "2026-12-16T18:00:00Z", "Developed", "In Progress", 10),
    event(11, "2026-12-16T19:00:00Z", "In Reviewed", "In Progress", 10),
    event(12, "2026-12-16T20:00:00Z", "Done", "Reopen", 10),
  ]],
  [11, [event(20, "2026-12-16T19:00:00Z", "In Progress", "Developed", 11)]],
  [13, [event(30, "2026-12-16T19:00:00Z", "In Progress", "Developed", 13)]],
]);
const eventReport = computeDailyReport(eventWork, [], [], "2026-12-17", "A", new Date("2026-12-17T03:00:00Z"), normalized, new Map());
assert.equal(eventReport.kpis.returnedToday.value, 1, "two return events are one distinct ticket");
assert.equal(eventReport.kpis.returnedToday.eventCount, 2, "duplicate return event is removed");
assert.equal(eventReport.kpis.reopenedToday.value, 1);
assert.equal(eventReport.kpis.reopenedToday.eventCount, 1);
assert.equal(eventReport.kpis.createdToday.value, 0, "pre-window tickets are not creations");
assert.equal(eventReport.kpis.devHandoffsToday.value, 1, "member filter includes A and excludes B");
assert.equal(eventReport.kpis.devHandoffsToday.eventCount, 1);
assert.equal(eventReport.kpis.startedToday.notCovered, 1, "Task/Bug without history is not covered");
assert.notEqual(eventReport.kpis.startedToday.value, 0, "covered event KPI is not silently zeroed by no-history tickets");
assert.equal(eventReport.kpis.returnedToday.tickets[0]?.actor?.state, "known");
assert.equal(eventReport.kpis.returnedToday.tickets[0]?.actor?.state === "known" && eventReport.kpis.returnedToday.tickets[0].actor.name, "History Actor");
assert.equal(eventReport.kpis.returnedToday.tickets[0]?.assignee, "A", "actor remains separate from current assignee");
console.log("daily-report fixtures passed");
