import assert from "node:assert/strict";
import { resolveCompletionDate } from "../core/domain/completion";
import { extractDailyEvents } from "../core/domain/daily-events";
import type { NormalizedEvent } from "../core/domain/normalized-event";
import type { WorkPackage } from "../core/domain/types";

const wp = (id: number, statusLabel = "Done", createdAt = "2026-12-01T00:00:00Z"): WorkPackage => ({ id, subject: `#${id}`, type: "Task", status: "Closed", statusLabel, priority: "Normal", project: "P", assignee: "A", author: "A", createdAt, updatedAt: "2026-12-09T00:00:00Z", closedAt: "2026-12-09T00:00:00Z", percentDone: 100 });
const history = new Map([[1, [
  { at: "2026-12-09T02:00:00Z", status: "Done" },
  { at: "2026-10-28T02:00:00Z", status: "Developed" },
]]] as const);
assert.deepEqual(resolveCompletionDate(wp(1), history), { at: "2026-10-28T02:00:00Z", source: "history" });
assert.deepEqual(resolveCompletionDate(wp(3), new Map([[3, [
  { at: "2026-12-09T00:00:00Z", status: "Closed" },
  { at: "2026-12-08T00:00:00Z", status: "Confirmed" },
]]] as const)), { at: "2026-12-08T00:00:00Z", source: "history" });
assert.deepEqual(resolveCompletionDate(wp(4), new Map([[4, [
  { at: "2026-12-09T00:00:00Z", status: "Done" },
  { at: "2026-12-08T00:00:00Z", status: "Reopen" },
  { at: "2026-12-01T00:00:00Z", status: "Done" },
]]] as const)), { at: "2026-12-09T00:00:00Z", source: "history" });
assert.equal(resolveCompletionDate(wp(2), new Map()).source, "fallback");
const event = (activityId: number, occurredAt: string, before: string, after: string): NormalizedEvent => ({ activityId, version: activityId, wpId: 1, occurredAt, kind: "status", before, after, actor: { state: "unknown" }, provenance: { source: "activity-raw-text", mappingVersion: "fixture" } });
const events = extractDailyEvents([wp(1)], new Map([[1, [event(1, "2026-12-10T01:00:00Z", "Done", "Reopen"), event(2, "2026-12-10T02:00:00Z", "Done", "Reopen"), event(3, "2026-12-10T03:00:00Z", "Developed", "In Reviewed")]]]), { from: "2026-12-10", to: "2026-12-11" }, history);
assert.equal(events.events.filter((item) => item.kind === "returned").length, 0);
assert.equal(events.events.filter((item) => item.kind === "reopened").length, 2);
assert.equal(events.events.filter((item) => item.kind === "created").length, 0);
assert.equal(events.distinctTicketCount, 1);
assert.equal(events.eventCount, 2);
console.log("completion and daily event checks passed");
