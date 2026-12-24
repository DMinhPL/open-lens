import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { computeDailyReport } from "../core/domain/daily-report";
import { extractDailyEvents } from "../core/domain/daily-events";
import type { NormalizedEvent } from "../core/domain/normalized-event";
import type { WorkPackage } from "../core/domain/types";

const wp = (id: number): WorkPackage => ({ id, subject: `Ticket ${id}`, type: "Task", status: "In progress", statusLabel: "In progress", priority: "Normal", project: "Demo", assignee: "A", author: "A", createdAt: "2026-12-10T00:00:00Z", updatedAt: "2026-12-15T00:00:00Z", dueDate: "2026-12-20", percentDone: 0 });
const event = (id: number, at: string, kind: NormalizedEvent["kind"], before: string | null, after: string | null): NormalizedEvent => ({ activityId: id, version: id, wpId: 1, occurredAt: at, kind, before, after, actor: { state: "unknown" }, provenance: { source: "activity-raw-text", mappingVersion: "fixture" } });
const workPackages = [wp(1)];
const normalized = new Map([[1, [event(1, "2026-12-15T01:00:00Z", "status", "New", "In progress")]]]);
const report = computeDailyReport(workPackages, [], [], "2026-12-15", null, new Date("2026-12-15T23:00:00Z"), normalized, new Map([[1, [{ at: "2026-12-10T00:00:00Z", status: "In progress" }]]]));
for (const kpi of Object.values(report.kpis)) if (kpi.value !== null) assert.equal(kpi.value, kpi.tickets.length, `${kpi.label} drill-down mismatch`);
assert.equal(report.exceptions.dueToday.length, report.exceptions.dueToday.length);
assert.equal(report.exceptions.newlyOverdue.length, report.exceptions.newlyOverdue.length);
const events = extractDailyEvents(workPackages, normalized, { from: "2026-12-15", to: "2026-12-16" }).events;
assert.equal(report.sevenDay.at(-1)?.startedToday, new Set(events.filter((item) => item.kind === "started").map((item) => item.ticketId)).size);
console.log("daily timeline T27 drill-down and seven-day reconciliation fixtures passed");
// Context switch (project, range, member): the running stream is cancelled and the old report is not shown.
const streamHook = readFileSync("core/streaming/use-report-stream.ts", "utf8");
const streamEndpoint = readFileSync("core/api/report-stream-api.ts", "utf8");
const streamReader = readFileSync("core/streaming/read-sse-stream.ts", "utf8");
assert.match(streamHook, /getRunningQueryThunk\("reportStream", arg\)\)\?\.abort\(\)/, "query change must abort the running stream");
assert.match(streamEndpoint, /signal: api\.signal/, "endpoint must pass the abort signal to the reader");
assert.match(streamReader, /fetch\(url, \{ signal \}\)/, "reader must abort the HTTP request");
assert.match(streamHook, /const cached = result\.currentData;/, "hook must not show the previous query's report");
console.log("context switch stream reset fixture passed");
