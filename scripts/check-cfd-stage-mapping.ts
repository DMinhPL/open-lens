import assert from "node:assert/strict";
import { CFD_EXCLUDED_STATUSES, CFD_STAGES, getCfdStage } from "@/core/domain/cfd-stages";
import { getStatusGroup, hasStatusMapping } from "@/core/domain/status-groups";
import { computeFlowSnapshots, flowStageOn } from "@/core/domain/flow";
import type { DateRange, OpenProjectStatus, WorkPackage } from "@/core/domain/types";

const statuses: OpenProjectStatus[] = [];
const stageToGroup = {
  unknown: undefined,
  unmapped: undefined,
  backlog: "open",
  pending: "pending",
  inProgress: "inProgress",
  qc: "review",
  done: "done",
} as const;

const userStoryGroups = {
  "in specification": "open",
  specified: "open",
  ready: "open",
  "ready to demo": "review",
  "deployed demo": "review",
  "ready to sat": "review",
  "done sat": "review",
  deploying: "review",
  "ready to live": "review",
  "deployed live": "done",
} as const;

for (const stage of CFD_STAGES) {
  for (const status of stage.statuses) {
    assert.equal(getCfdStage(status), stage.key, `CFD stage unchanged: ${status}`);
    assert.equal(getStatusGroup(status, statuses), stageToGroup[stage.key], `CFD group unchanged: ${status}`);
  }
}

for (const status of CFD_EXCLUDED_STATUSES) {
  assert.equal(getCfdStage(status), null, `excluded stage unchanged: ${status}`);
  assert.equal(getStatusGroup(status, statuses), "cancelled", `excluded group unchanged: ${status}`);
}

for (const [status, group] of Object.entries(userStoryGroups)) {
  assert.equal(getCfdStage(status), undefined, `User Story remains outside CFD: ${status}`);
  assert.equal(getStatusGroup(status, statuses), group, `User Story group unchanged: ${status}`);
}

assert.equal(getCfdStage("  tEsTiNg  "), "qc", "Testing normalizes to QC");
assert.equal(getStatusGroup(" \tTESTING\n ", statuses), "review", "Testing normalizes to review");

const testingTicket: WorkPackage = {
  id: 9001,
  subject: "Testing fixture",
  type: "Task",
  status: "Testing" as WorkPackage["status"],
  statusLabel: "Testing",
  priority: "Normal",
  project: "fixture",
  assignee: "A",
  author: "A",
  createdAt: "2024-01-01T09:00:00Z",
  updatedAt: "2024-01-02T10:00:00Z",
  percentDone: 0,
};
const range: DateRange = { from: "2024-01-01", to: "2024-01-03" };
const history = new Map();
assert.equal(flowStageOn(testingTicket, new Date("2024-01-03T00:00:00Z"), history), "qc", "Testing flow stage is QC");
const snapshots = computeFlowSnapshots([testingTicket], range, history);
assert.ok(snapshots.length > 0 && snapshots.every(({ counts }) => counts.qc === 1 && counts.backlog === 0), "Testing ticket lands in QC, not Backlog");

// R5 / D5: unmapped statuses are explicit, never silently Backlog.
for (const stage of CFD_STAGES) for (const status of stage.statuses) assert.ok(hasStatusMapping(status), `mapped: ${status}`);
for (const status of CFD_EXCLUDED_STATUSES) assert.ok(hasStatusMapping(status), `excluded is mapped: ${status}`);
for (const status of Object.keys(userStoryGroups)) assert.ok(hasStatusMapping(status), `User Story mapped: ${status}`);
assert.ok(hasStatusMapping("  Ready To Demo "), "mapping ignores case and spaces");
assert.equal(hasStatusMapping("Scheduled"), false, "a status in no list is unmapped");
assert.equal(getStatusGroup("Scheduled", [{ id: 1, name: "Scheduled", isClosed: true } as OpenProjectStatus]), "done", "group fallback still uses isClosed");

const unmappedTicket: WorkPackage = { ...testingTicket, id: 9002, status: "Scheduled" as WorkPackage["status"], statusLabel: "Scheduled" };
assert.equal(flowStageOn(unmappedTicket, new Date("2024-01-03T00:00:00Z"), history), "unmapped", "no history: unmapped status is its own band");
const unmappedHistory = new Map([[9002, [{ at: "2024-01-01T09:00:00Z", status: "Scheduled" }]]]);
assert.equal(flowStageOn(unmappedTicket, new Date("2024-01-03T00:00:00Z"), unmappedHistory), "unmapped", "history: unmapped status is its own band");
const unmappedSnapshots = computeFlowSnapshots([unmappedTicket, testingTicket], range, history);
assert.ok(unmappedSnapshots.every(({ counts }) => counts.unmapped === 1 && counts.backlog === 0 && counts.qc === 1), "unmapped band counted, Backlog untouched");

console.log("GREEN: all CFD stage mapping checks passed");
