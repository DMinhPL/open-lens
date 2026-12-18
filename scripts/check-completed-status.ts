// Regression check for completed-ticket semantics used by stats, throughput, and cycle time.
import assert from "node:assert/strict";
import {
  computeCycleTime,
  computeTypeThroughput,
  computeWeeklyThroughput,
  isWorkPackageCompleted,
} from "@/core/domain/stats";
import type { DateRange, WorkPackage } from "@/core/domain/types";

const range: DateRange = { from: "2024-01-01", to: "2024-01-08" };
let nextId = 1;
const wp = (statusLabel: string, type = "Task"): WorkPackage => {
  const id = nextId++;
  return {
    id,
    subject: `WP ${id}`,
    type,
    status: statusLabel,
    statusLabel,
    priority: "Normal",
    project: "fixture",
    assignee: "A",
    author: "A",
    createdAt: "2024-01-01T09:00:00Z",
    updatedAt: "2024-01-02T10:00:00Z",
    closedAt: "2024-01-02T10:00:00Z",
    percentDone: 0,
  } as WorkPackage;
};

const expectedCompleted = new Map<string, boolean>([
  ["Done", true],
  ["Developed", true],
  ["  cOnFiRmEd  ", true],
  [" \tCLOSED\n", true],
  ["Cancelled", false],
  ["Rejected", false],
  ["Resolved", false],
  ["In Reviewed", false],
  ["Testing", false],
  ["In Progress", false],
  ["Open", false],
  ["New", false],
]);

for (const [statusLabel, expected] of expectedCompleted) {
  assert.equal(isWorkPackageCompleted(wp(statusLabel)), expected, `completed rule: ${JSON.stringify(statusLabel)}`);
}

const packages = [wp("Confirmed"), wp("Closed"), wp("Cancelled")];
const weekly = computeWeeklyThroughput(packages, range);
assert.equal(weekly.reduce((sum, point) => sum + point.completedCount, 0), 2, "closedInRange via weekly throughput counts Confirmed and Closed only");

const typeThroughput = computeTypeThroughput(packages, range);
assert.deepEqual(typeThroughput.find((entry) => entry.type === "Task"), { type: "Task", created: 3, completed: 2 }, "type throughput counts Confirmed and Closed only");

const cycleTime = computeCycleTime(packages, range);
assert.deepEqual(cycleTime.map((entry) => entry.statusLabel), ["Confirmed", "Closed"], "cycle time counts Confirmed and Closed only");

console.log("GREEN: all completed-status checks passed");
