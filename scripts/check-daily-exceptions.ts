import assert from "node:assert/strict";
import { newlyOverdue, noStatusMovement, NO_MOVEMENT_THRESHOLD_DAYS } from "@/core/domain/daily-exceptions";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { WorkPackage } from "@/core/domain/types";
import { normalizeActivities, type RawActivity } from "@/core/openproject/openproject-api";

const wp = (id: number, dueDate: string, status = "In Progress"): WorkPackage => ({ id, subject: `Ticket ${id}`, type: "Task", status: "In progress", statusLabel: status, priority: "Normal", project: "Demo", assignee: "A", author: "A", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", dueDate, percentDone: 0 });
const event = (wpId: number, activityId: number, at: string, kind: NormalizedEvent["kind"], before: string | null, after: string | null): NormalizedEvent => ({ wpId, activityId, version: activityId, occurredAt: at, kind, before, after, actor: { state: "unknown" }, provenance: { source: "activity-raw-text", mappingVersion: "fixture" } });
const history = new Map([[1, [{ at: "2026-12-16T00:00:00Z", status: "In Progress" }]], [2, [{ at: "2026-12-16T00:00:00Z", status: "In Progress" }]], [3, [{ at: "2026-12-15T00:00:00Z", status: "In Progress" }, { at: "2026-12-16T16:00:00Z", status: "Developed" }]]]);
const events = new Map<number, readonly NormalizedEvent[]>([
  [1, [event(1, 1, "2026-12-16T00:00:00Z", "status", "New", "In Progress")]],
  [2, [event(2, 1, "2026-12-16T00:00:00Z", "status", "New", "In Progress"), event(2, 2, "2026-12-16T20:00:00Z", "deadline", "2026-12-17", "2026-12-18")]],
  [3, [event(3, 1, "2026-12-16T00:00:00Z", "status", "New", "In Progress")]],
]);
const overdue = newlyOverdue([wp(1, "2026-12-16"), wp(2, "2026-12-17"), wp(3, "2026-12-16"), wp(4, "2026-12-16")], [], "2026-12-17", events, history);
assert.deepEqual(overdue.items.map((item) => item.workPackage.id), [1]);
assert.equal(overdue.notCovered, 1);
assert.equal(overdue.items[0]?.deadlineEvidence, "current-only");

const setLaterActivity: RawActivity = { id: 50, version: 1, createdAt: "2026-12-15T00:00:00Z", details: [{ raw: "Release Dev set to 20 Dec 2026" }], _links: { user: { href: "/api/v3/users/11", title: "Placeholder User" } } };
const setLaterNormalized = normalizeActivities([setLaterActivity], [], 5, "daily-exceptions-fixture");
assert.equal(setLaterNormalized.events[0]?.after, "2026-12-20");
const setLater = new Map<number, readonly NormalizedEvent[]>([[5, setLaterNormalized.events]]);
const setLaterResult = newlyOverdue([wp(5, "2026-12-10")], [], "2026-12-13", setLater, new Map([[5, [{ at: "2026-12-01T00:00:00Z", status: "In Progress" }]]]));
assert.equal(setLaterResult.items.length, 0, "a future first set-to event must leave the field empty before it occurs");

const movementEvents = new Map<number, readonly NormalizedEvent[]>([
  [1, [event(1, 1, "2026-12-14T03:00:00Z", "status", "New", "In Progress")]],
  [2, [event(2, 1, "2026-12-14T18:00:00Z", "status", "New", "In Progress")]],
  [3, [event(3, 1, "2026-12-14T03:00:00Z", "status", "New", "Open")]],
]);
const movement = noStatusMovement([wp(1, "2026-12-20"), wp(2, "2026-12-20"), wp(3, "2026-12-20")], [], "2026-12-17", movementEvents);
assert.equal(NO_MOVEMENT_THRESHOLD_DAYS, 3);
assert.deepEqual(movement.items.map((item) => item.workPackage.id), [1]);
assert.equal(noStatusMovement([wp(1, "2026-12-20")], [], "2026-12-17", movementEvents, 5).items.length, 0);
console.log("daily-exceptions fixtures passed");
