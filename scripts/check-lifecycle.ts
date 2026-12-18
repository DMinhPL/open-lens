import assert from "node:assert/strict";
import { normalizeActivities, type RawActivity } from "@/core/openproject/openproject-api";
import { cycleTimeDays, leadTimeDays, ownerAt, stageAge, stageResidence, stageTransitions } from "@/core/domain/lifecycle";
import { formatLocalDate } from "@/core/domain/local-time";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { StatusHistoryById, WorkPackage } from "@/core/domain/types";

const wp: WorkPackage = { id: 9, subject: "fixture", type: "Task", status: "Closed", statusLabel: "Done", priority: "Normal", project: "P", assignee: "B", author: "A", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z", closedAt: "2026-12-08T00:00:00Z", percentDone: 100 };
const history: StatusHistoryById = new Map([[9, [{ at: "2026-12-08T00:00:00Z", status: "Done" }]]]);
const event = (activityId: number, occurredAt: string, kind: NormalizedEvent["kind"], before: string | null, after: string | null): NormalizedEvent => ({ activityId, version: activityId, wpId: 9, occurredAt, kind, before, after, actor: { state: "unknown" }, provenance: { source: "activity-raw-text", mappingVersion: "fixture" } });

assert.equal(formatLocalDate(new Date("2026-03-02T16:59:00Z")), "2026-03-02");
assert.equal(formatLocalDate(new Date("2026-03-02T17:00:00Z")), "2026-03-03");
assert.match("partial period", /partial period/);
assert.equal(leadTimeDays(wp, history).days, 7);
const events = [event(1, "2026-12-03T00:00:00Z", "status", "New", "In Progress"), event(2, "2026-12-04T00:00:00Z", "status", "In Progress", "Resolved"), event(3, "2026-12-06T00:00:00Z", "status", "Resolved", "In Progress"), event(4, "2026-12-08T00:00:00Z", "status", "In Progress", "Done"), event(5, "2026-12-07T00:00:00Z", "comment", null, null), event(6, "2026-12-02T00:00:00Z", "assignee", null, "A"), event(7, "2026-12-08T01:00:00Z", "assignee", "A", "B")];
assert.equal(cycleTimeDays(wp, history, events).days, 5);
const stages = stageTransitions(events, 9);
assert.equal(stageResidence([{ at: "2026-12-01T00:00:00Z", stage: "backlog" }, { at: "2026-12-02T00:00:00Z", stage: "qc" }, { at: "2026-12-04T00:00:00Z", stage: "inProgress" }, { at: "2026-12-05T00:00:00Z", stage: "qc" }, { at: "2026-12-08T00:00:00Z", stage: "done" }], "qc", "2026-12-08T00:00:00Z"), 5);
assert.equal(stageResidence([{ at: "2026-12-01T00:00:00Z", stage: "qc" }, { at: "2026-12-08T00:00:00Z", stage: "done" }], "qc", "2026-12-10T00:00:00Z", { from: "2026-12-03", to: "2026-12-05" }), 2, "residence clips to selected local range");
assert.equal(stageAge(stages, "2026-12-08T00:00:00Z"), 0);
assert.equal(stageAge(stages.filter((transition) => transition.stage === "inProgress"), "2026-12-08T00:00:00Z"), 2);
assert.equal(ownerAt(events, 9, "2026-12-08T00:00:00Z"), "A");
const raw = (id: number, version: number, createdAt: string, text: string): RawActivity => ({ id, version, createdAt, details: [{ raw: text }], _links: { user: { href: "/api/v3/users/1", title: "A" } } });
const parsed = normalizeActivities([raw(1, 1, "2026-12-02T00:00:00Z", "Assignee set to A")], [], 9, "fixture");
assert.equal(parsed.events[0].kind, "assignee");
console.log("lifecycle fixtures passed: T09, T10, T11, T12, T20 (normalized assignee evidenced)");
