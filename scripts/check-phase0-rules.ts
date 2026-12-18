import assert from "node:assert/strict";
import { computeBurnup, computeCumulativeFlow } from "@/core/domain/stats";
import { getCfdStage } from "@/core/domain/cfd-stages";
import { computeMemberWorkload } from "@/core/domain/pm-stats";
import { countStuckTickets, isWorkPackageCompleted } from "@/core/domain/stats";
import type { DateRange, OpenProjectProjectMember, WorkPackage } from "@/core/domain/types";

const range: DateRange = { from: "2024-01-01", to: "2024-01-03" };
const member: OpenProjectProjectMember = { id: 1, name: "A" };
const fixture = (id: number, statusLabel: string): WorkPackage => ({
  id, subject: `OD-3 ${statusLabel}`, type: "Task", status: statusLabel as WorkPackage["status"], statusLabel,
  priority: "Normal", project: "fixture", assignee: "A", author: "A",
  createdAt: "2024-01-01T09:00:00Z", updatedAt: "2024-01-02T10:00:00Z",
  closedAt: "2024-01-02T10:00:00Z", percentDone: 100,
});

const od3 = ["Done", "Developed", "Confirmed", "Closed", "Cancelled", "Testing"].map((status, i) => fixture(i + 1, status));
const memberRow = computeMemberWorkload(od3, [member], []).find((row) => row.memberName === "A");
assert.ok(memberRow, "OD-3 member row exists");
const finished = od3.filter(isWorkPackageCompleted);
assert.equal(finished.length, 4, "OD-3 finished set is Done/Developed/Confirmed/Closed");
assert.equal(memberRow.doneCount, 4, "OD-3 Team breakdown done group agrees");
assert.equal(memberRow.cancelledCount, 1, "OD-3 Cancelled is separate from finished");
assert.equal(od3.filter((wp) => getCfdStage(wp.statusLabel!) === "done").length, 4, "OD-3 CFD Done band agrees");
assert.equal(computeBurnup(od3, range).at(-1)?.completed, 4, "OD-3 Burnup completed agrees");
assert.equal(computeCumulativeFlow(od3, range).at(-1)?.done, 4, "OD-3 CFD final Done count agrees");
assert.deepEqual(finished.map((wp) => wp.statusLabel), ["Done", "Developed", "Confirmed", "Closed"], "OD-3 finished identities agree");

const old = (statusLabel: string): WorkPackage => ({ ...fixture(100 + statusLabel.length, statusLabel), updatedAt: "2020-01-01T00:00:00Z" });
const stuck = countStuckTickets([old("Done"), old("Cancelled"), old("Closed"), old("confirmed"), old("done"), old("Testing")]);
assert.deepEqual(stuck.map((wp) => wp.statusLabel), ["confirmed", "done", "Testing"], "OD-4 literal case-sensitive exclusions remain frozen");
assert.equal(countStuckTickets([old("Testing")], 2).length, 1, "OD-4 threshold excludes only updates older than two days");
assert.equal(countStuckTickets([old("Testing")], 100000).length, 0, "OD-4 threshold excludes updates within the configured window");

console.log("GREEN: Phase 0 OD-3 consistency and OD-4 freeze checks passed");
