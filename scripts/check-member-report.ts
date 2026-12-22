import assert from "node:assert/strict";
import { computeMemberReport } from "@/core/domain/member-report";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { StatusHistoryById, WorkPackage } from "@/core/domain/types";

const wp = (id: number, type: "Task" | "Bug", assignee: string): WorkPackage => ({ id, subject: `T${id}`, type, status: "Closed", statusLabel: type === "Bug" ? "Resolved" : "Done", priority: "Normal", project: "P", assignee, author: "A", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-10T00:00:00Z", percentDone: 100 });
const event = (wpId: number, at: string, after: string, actorName = "Developer"): NormalizedEvent => ({ activityId: Number(at.slice(-2)), version: 1, wpId, occurredAt: at, kind: "status", before: null, after, actor: { state: "known", id: 1, name: actorName, href: "" }, provenance: { source: "activity-raw-text", mappingVersion: "fixture" } });
const work = [wp(20, "Task", "B"), wp(21, "Task", "A"), wp(22, "Bug", "B")];
const history: StatusHistoryById = new Map(work.map((item) => [item.id, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }]]));
const normalized = new Map<number, readonly NormalizedEvent[]>([
  [20, [{ ...event(20, "2026-01-01T00:00:00Z", "A"), kind: "assignee", after: "A" }, event(20, "2026-01-05T00:00:00Z", "Done"), { ...event(20, "2026-01-06T00:00:00Z", "Done"), kind: "assignee", after: "B" }]],
  [21, [{ ...event(21, "2026-01-01T00:00:00Z", "A"), kind: "assignee", after: "A" }, event(21, "2026-01-05T00:00:00Z", "Done", "QC reviewer")]],
  [22, [{ ...event(22, "2026-01-01T00:00:00Z", "B"), kind: "assignee", after: "B" }, event(22, "2026-01-05T00:00:00Z", "Resolved", "QC reviewer")]],
]);
const range = { from: "2026-01-01", to: "2026-01-31" };
const a = computeMemberReport(work, "A", range, history, normalized);
assert.equal(a.throughput.total, 2, "owner at event keeps both completed items with A");
assert.equal(a.throughput.items.find((item) => item.id === 20)?.ownerAtEvent, "A", "T20 owner-at-event is retained after reassignment");
assert.equal(a.throughput.items.find((item) => item.id === 21)?.actor, "QC reviewer", "T21 actor is shown separately");
const b = computeMemberReport(work, "B", range, history, normalized);
assert.equal(b.throughput.total, 1, "current assignee does not steal T20; B retains its own T22 event credit");
assert.equal(b.throughput.items.some((item) => item.id === 20), false, "T20 remains credited to A after reassignment");
const unknown = computeMemberReport([{ ...wp(23, "Task", "unknown"), assignee: "unknown" }], "unknown", range, new Map([[23, [{ at: "2026-01-02T00:00:00Z", status: "In Progress" }]]]), new Map([[23, [event(23, "2026-01-05T00:00:00Z", "Done")]]]));
assert.equal(unknown.throughput.items[0]?.ownerAtEvent, "unknown", "unknown owner is explicit");
console.log("member report fixtures passed: T20 owner-at-event, T21 actor separation, unknown owner");
