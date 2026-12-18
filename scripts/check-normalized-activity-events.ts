import { normalizeActivities, type RawActivity } from "@/core/openproject/openproject-api";

let failures = 0;
function expect(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

const activity = (id: number, version: number, raw: string, user = "/api/v3/users/11"): RawActivity => ({
  id, version, createdAt: `2026-12-${String(version).padStart(2, "0")}T00:00:00Z`,
  details: [{ raw }], _links: { user: { href: user, title: "Placeholder User" } },
});

const result = normalizeActivities([
  { ...activity(3, 3, "Assignee set to Placeholder Person"), details: [{ raw: "Assignee set to Placeholder Person" }, { raw: "Status changed from New to In progress" }, { raw: "Finish date changed from 05 Dec 2026 to 12 Dec 2026" }] },
  activity(1, 1, "Assignee set to Placeholder Person"),
  activity(2, 2, "Release Dev set to 09 Dec 2026"),
  activity(3, 3, "Status changed from New to In progress"),
  activity(4, 4, "Dates changed by changes to related #99"),
  activity(5, 5, "Status set to Renamed Status"),
  activity(6, 6, "Comment body is intentionally not retained"),
  activity(7, 7, "État défini sur Nouveau"),
], ["New", "In progress"], 42, "normalized-activity-v1");

expect("multi-detail events and duplicate activity handling", result.events.map((event) => [event.activityId, event.kind]), [[1, "assignee"], [2, "deadline"], [3, "assignee"], [3, "status"], [3, "deadline"], [4, "deadline"], [5, "status"], [6, "other"], [7, "other"]]);
const statusEvent = result.events.find((event) => event.activityId === 3 && event.kind === "status");
const finishEvent = result.events.find((event) => event.activityId === 3 && event.deadlineField === "dueDate");
expect("status detail 2 before/after", [statusEvent?.before, statusEvent?.after], ["New", "In progress"]);
expect("deadline detail 3 parsing", [finishEvent?.before, finishEvent?.after, finishEvent?.deadlineField], ["2026-12-05", "2026-12-12", "dueDate"]);
expect("deadline parsing and field identity", [result.events[1].kind, result.events[1].before, result.events[1].after, result.events[1].deadlineField], ["deadline", null, "2026-12-09", "releaseDev"]);
expect("related date event is uncertain", [result.events.find((event) => event.activityId === 4)?.kind, result.events.find((event) => event.activityId === 4)?.deadlineUncertain], ["deadline", true]);
expect("comment-like unrecognized detail is other", result.events.find((event) => event.activityId === 6)?.kind, "other");
expect("actor and provenance retained", [result.events[0].actor, result.events[0].provenance], [{ state: "known", id: 11, name: "Placeholder User", href: "/api/v3/users/11" }, { source: "activity-raw-text", mappingVersion: "normalized-activity-v1" }]);
expect("coverage diagnostics", result.diagnostics.map((diagnostic) => diagnostic.kind), ["duplicate-dropped", "unmapped-status", "unparsed-activity", "unsupported-locale"]);

const continuity = normalizeActivities([
  activity(20, 5, "Status set to New"),
  activity(21, 6, "Status set to New"),
  activity(22, 8, "Status set to New"),
], ["New"], 42, "normalized-activity-v1");
expect("missing initial state and gap are explicit", continuity.diagnostics.map((diagnostic) => diagnostic.kind), ["missing-initial-state", "version-gap"]);

const comment = normalizeActivities([{ id: 30, version: 1, createdAt: "2026-12-01T00:00:00Z" }], [], 42, "normalized-activity-v1");
expect("empty details become comment", comment.events[0].kind, "comment");
expect("comment body is never retained", [comment.events[0].before, comment.events[0].after], [null, null]);

const realDeadlineForms = normalizeActivities([
  activity(40, 1, "Release Dev set to 09 Dec 2026"),
  activity(41, 2, "Finish date changed from 05 Dec 2026 to 12 Dec 2026"),
  activity(42, 3, "Release Dev deleted (09 Dec 2026)"),
  activity(43, 4, "Dates changed by changes to related #99"),
], [], 42, "normalized-activity-v1");
expect("finish date parsing", [realDeadlineForms.events[1].before, realDeadlineForms.events[1].after, realDeadlineForms.events[1].deadlineField], ["2026-12-05", "2026-12-12", "dueDate"]);
expect("deadline deletion is uncertain", [realDeadlineForms.events[2].deadlineUncertain, realDeadlineForms.events[2].after], [true, null]);
expect("related date change is uncertain", [realDeadlineForms.events[3].kind, realDeadlineForms.events[3].deadlineUncertain], ["deadline", true]);

console.log(failures ? `\nRED: ${failures} check(s) failed` : "\nGREEN: all checks passed");
process.exit(failures ? 1 : 0);
