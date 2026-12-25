import assert from "node:assert/strict";
import { computeStoryMap, QC_PROGRESS_CREDIT, type StoryBox, type StoryMapReport } from "@/core/domain/story-map";
import type { StatusHistoryById, WorkPackage } from "@/core/domain/types";

/** Fixture checks for the Story Map (spec @doc/specs/2026-12-25/story-map-parking-lot-diagram, AC-2 to AC-15). */

const asOf = new Date("2026-06-15T05:00:00Z"); // 12:00 Asia/Ho_Chi_Minh
const range = { from: "2026-06-01", to: "2026-06-30" };

function wp(id: number, type: string, statusLabel: string, extra: Partial<WorkPackage> = {}): WorkPackage {
  return {
    id,
    subject: `${type} ${id}`,
    type,
    status: "In progress",
    statusLabel,
    priority: "Normal",
    project: "P",
    assignee: "A",
    author: "A",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    percentDone: 0,
    ...extra,
  };
}

const done = (at: string) => [{ at, status: "Done" }];

function run(workPackages: WorkPackage[], history: StatusHistoryById = new Map()): StoryMapReport {
  return computeStoryMap({ workPackages, range, history, statuses: null, asOf });
}

function box(report: StoryMapReport, key: string): StoryBox {
  const found = report.groups.flatMap((group) => group.boxes).find((item) => item.key === key);
  assert.ok(found, `box ${key} should be shown`);
  return found;
}

function hasBox(report: StoryMapReport, key: string): boolean {
  return report.groups.some((group) => group.boxes.some((item) => item.key === key));
}

// AC-2 / AC-3 / AC-4: counting, Cancelled excluded, Resolved not done, Developed done, grandchildren ignored.
{
  const report = run([
    wp(1, "Epic", "New"),
    wp(10, "User Story", "Specified", { parentId: 1 }),
    wp(11, "Task", "Done", { parentId: 10 }),
    wp(12, "Bug", "Confirmed", { parentId: 10 }),
    wp(13, "Task", "In Progress", { parentId: 10 }),
    wp(14, "Bug", "Cancelled", { parentId: 10 }),
    wp(15, "Task", "Open", { parentId: 11 }), // grandchild
    wp(20, "User Story", "Specified", { parentId: 1 }),
    wp(21, "Bug", "Resolved", { parentId: 20 }),
    wp(22, "Task", "Developed", { parentId: 20 }),
  ]);
  const story = box(report, "story-10");
  assert.equal(story.done, 2, "AC-2 done");
  assert.equal(story.total, 3, "AC-2 total excludes Cancelled");
  assert.equal(story.progressPercent, 67, "AC-2 percent");
  assert.deepEqual(story.mix, { task: 2, bug: 1, feedback: 0 }, "AC-4 grandchild not in mix");
  assert.deepEqual(story.children.map((child) => child.id).sort(), [11, 12, 13], "AC-4 grandchild not counted");
  const resolved = box(report, "story-20");
  assert.equal(resolved.done, 1, "AC-3 Resolved not done, Developed done");
  assert.equal(resolved.state, "inProgress");
  assert.equal(resolved.inQc, 1, "D38 Resolved is in QC");
  assert.equal(resolved.progressPercent, Math.round(((1 + QC_PROGRESS_CREDIT) / 2) * 100), "D38 QC work counts the QC credit, not 0");
}

// AC-5: no counted children → Not broken down, no percentage.
{
  const report = run([wp(30, "User Story", "Specified"), wp(31, "Bug", "Rejected", { parentId: 30 })]);
  const story = box(report, "story-30");
  assert.equal(story.state, "notBrokenDown", "AC-5 state");
  assert.equal(story.progressPercent, null, "AC-5 no percent");
  assert.equal(report.summary.notBrokenDown, 1);
}

// AC-6: overdue child, or own target date past while incomplete → Needs attention.
{
  const report = run([
    wp(40, "User Story", "Specified"),
    wp(41, "Bug", "In Progress", { parentId: 40, dueDate: "2026-06-10" }),
    wp(42, "Task", "In Progress", { parentId: 40, dueDate: "2026-07-10" }),
    wp(50, "User Story", "Specified", { dueDate: "2026-06-01" }),
    wp(51, "Task", "Resolved", { parentId: 50 }),
    wp(60, "User Story", "Specified", { dueDate: "2026-06-01" }),
    wp(61, "Task", "Done", { parentId: 60 }),
  ], new Map([[61, done("2026-06-02T03:00:00Z")]]));
  assert.equal(box(report, "story-40").state, "attention", "AC-6 overdue child");
  assert.equal(box(report, "story-40").overdue, true);
  assert.equal(box(report, "story-50").state, "attention", "AC-6 own date past, QC child not overdue but story incomplete");
  assert.equal(box(report, "story-60").state, "complete", "complete story is not flagged for its past date");
}

// AC-7 / AC-8: progress comes from children; release status is only a label.
{
  const history: StatusHistoryById = new Map([
    [71, done("2026-06-05T03:00:00Z")],
    [72, done("2026-06-06T03:00:00Z")],
  ]);
  const report = run([
    wp(70, "User Story", "Ready to Demo"),
    wp(71, "Task", "Done", { parentId: 70 }),
    wp(72, "Bug", "Confirmed", { parentId: 70 }),
    wp(80, "User Story", "Deployed Live"),
    wp(81, "Task", "Done", { parentId: 80 }),
    wp(82, "Task", "Done", { parentId: 80 }),
    wp(83, "Task", "Open", { parentId: 80 }),
    wp(84, "Bug", "In Progress", { parentId: 80 }),
  ], history);
  const complete = box(report, "story-70");
  assert.equal(complete.state, "complete", "AC-7 all children done");
  assert.equal(complete.progressPercent, 100);
  assert.equal(complete.releaseStatus, "Ready to Demo", "AC-7 release status kept as label");
  const live = box(report, "story-80");
  assert.equal(live.progressPercent, 50, "AC-8 Deployed Live story at 50%");
  assert.equal(live.state, "inProgress", "AC-8 state from children");
}

// AC-9: Complete inside the range shown; Complete before the range hidden; old incomplete story shown.
{
  const history: StatusHistoryById = new Map([
    [91, done("2026-06-03T03:00:00Z")],
    [92, done("2026-05-20T03:00:00Z")],
    [93, done("2026-04-02T03:00:00Z")],
  ]);
  const report = run([
    wp(90, "User Story", "Specified"),
    wp(91, "Task", "Done", { parentId: 90 }),
    wp(92, "Task", "Done", { parentId: 90 }),
    wp(95, "User Story", "Specified"),
    wp(93, "Task", "Done", { parentId: 95 }),
    wp(96, "User Story", "Specified", { createdAt: "2025-01-01T00:00:00Z" }),
    wp(97, "Task", "Open", { parentId: 96 }),
  ], history);
  assert.equal(box(report, "story-90").finishedAt, "2026-06-03T03:00:00Z", "AC-9 finish = latest child completion");
  assert.equal(hasBox(report, "story-95"), false, "AC-9 finished before range hidden");
  assert.equal(box(report, "story-96").state, "notStarted", "AC-9 old incomplete story shown");
  assert.equal(report.summary.stories, 2, "hidden story not counted");
}

// AC-10 / AC-11 / AC-12 / AC-15: grouping, headers, ordering, outside-project parents.
{
  const report = run([
    wp(100, "Epic", "New", { subject: "Payments" }),
    wp(200, "Epic", "New", { subject: "checkout" }),
    wp(101, "User Story", "Specified", { parentId: 100, dueDate: "2026-08-01" }),
    wp(102, "Task", "Done", { parentId: 101 }),
    wp(103, "Task", "Open", { parentId: 101 }),
    wp(104, "User Story", "Specified", { parentId: 100 }),
    wp(105, "Task", "Open", { parentId: 104, dueDate: "2026-07-01" }),
    wp(106, "User Story", "Specified", { parentId: 100 }),
    wp(107, "Bug", "In Progress", { parentId: 106, dueDate: "2026-06-01" }),
    wp(201, "User Story", "Specified", { parentId: 200 }),
    wp(202, "Feedback", "Open", { parentId: 201 }),
    wp(300, "User Story", "Specified"),
    wp(301, "User Story", "Specified", { parentId: 999, parentTitle: "Other project epic" }),
  ]);
  assert.deepEqual(report.groups.map((group) => group.key), ["outside-999", "epic-200", "epic-100", "no-epic"], "AC-10 / D42 newest Epic first, No Epic last");
  const outside = report.groups.find((group) => group.key === "outside-999")!;
  assert.equal(outside.title, "Other project epic", "AC-15 title from parentTitle");
  assert.equal(outside.outsideProject, true, "AC-15 marked outside");
  const payments = report.groups.find((group) => group.key === "epic-100")!;
  assert.equal(payments.storyCount, 3, "AC-11 story count");
  assert.equal(payments.completeCount, 0);
  assert.equal(payments.done, 1, "AC-11 roll-up done");
  assert.equal(payments.total, 4, "AC-11 roll-up total");
  assert.equal(payments.progressPercent, 25, "AC-11 roll-up percent");
  assert.deepEqual(payments.boxes.map((item) => item.id), [106, 104, 101], "AC-12 / D43 same created date: newest id first");
  assert.equal(box(report, "story-104").targetDate, "2026-07-01", "AC-12 target falls back to latest child due date");
}

// AC-13 / AC-14: Epic-direct work box, parentless work excluded, nested story is its own box.
{
  const report = run([
    wp(400, "Epic", "New", { subject: "Payments" }),
    wp(401, "Task", "In Progress", { parentId: 400 }),
    wp(402, "Task", "Open"), // no parent
    wp(410, "User Story", "Specified", { parentId: 400 }),
    wp(411, "User Story", "Specified", { parentId: 410 }),
    wp(412, "Task", "Done", { parentId: 411 }),
    wp(413, "Task", "Open", { parentId: 410 }),
  ], new Map([[412, done("2026-06-04T03:00:00Z")]]));
  const group = report.groups.find((item) => item.key === "epic-400")!;
  const epicWork = box(report, "epic-work-400");
  assert.equal(epicWork.kind, "epicWork", "AC-13 Epic work box");
  assert.deepEqual(epicWork.children.map((child) => child.id), [401]);
  assert.ok(group.boxes.includes(epicWork), "AC-13 Epic work box in the Epic's group");
  const allIds = report.groups.flatMap((item) => item.boxes.flatMap((b) => b.children.map((child) => child.id)));
  assert.equal(allIds.includes(402), false, "AC-13 parentless work not shown");
  assert.ok(group.boxes.some((item) => item.key === "story-411"), "AC-14 nested story in parent story's Epic group");
  assert.equal(box(report, "story-411").total, 1, "AC-14 nested story counts its own work");
  assert.equal(box(report, "story-410").total, 2, "D26 parent rolls up its nested story's work");
  assert.deepEqual(box(report, "story-410").direct, { done: 0, total: 1 }, "D26 direct work kept apart");
  assert.equal(box(report, "story-411").parentStoryId, 410, "D28 nested story hangs under its parent");
  assert.deepEqual(box(report, "story-410").childStoryIds, [411]);
  assert.equal(group.total, 3, "D31 Epic roll-up counts nested work once (412, 413 and Epic work 401)");
  assert.equal(group.storyCount, 2, "Epic work box is not a story");
}

// Hierarchical roll-up (plan T01–T18, decisions D25–D32).
{
  // T03: 8/8, 4/6, 3/6 → 15/20 = 75%, not the average of the percentages. T04: direct work counted too.
  const wps: WorkPackage[] = [wp(500, "Epic", "New", { subject: "User Management" }), wp(510, "User Story", "Ready to SAT", { parentId: 500 })];
  let next = 600;
  const childStory = (id: number, doneCount: number, total: number) => {
    wps.push(wp(id, "User Story", "Specified", { parentId: 510 }));
    for (let i = 0; i < total; i += 1) wps.push(wp(next++, "Task", i < doneCount ? "Done" : "In Progress", { parentId: id }));
  };
  childStory(520, 8, 8);
  childStory(530, 4, 6);
  childStory(540, 3, 6);
  const report = run(wps);
  const parent = box(report, "story-510");
  assert.equal(parent.done, 15, "T03 done");
  assert.equal(parent.total, 20, "T03 total");
  assert.equal(parent.progressPercent, 75, "T03 count-weighted 75%");
  assert.equal(parent.remaining, 5);
  assert.equal(parent.childStoryCount, 3);
  assert.equal(parent.descendantStoryCount, 3);
  assert.equal(parent.releaseStatus, "Ready to SAT", "T14 native status untouched");
  assert.deepEqual(parent.direct, { done: 0, total: 0 });
  const group = report.groups.find((item) => item.key === "epic-500")!;
  assert.equal(group.total, 20, "T16 parent and children counted once in the Epic roll-up");
  assert.equal(report.summary.stories, 3, "T13 summary counts listed stories (520 finished before the range), not work");
  assert.deepEqual([...parent.childStoryIds].sort(), [520, 530, 540], "D28 the finished child stays under its parent");
}
{
  // T04 mixed children, T05 four levels, T06 duplicate record, T07/T08 cancelled.
  const report = run([
    wp(700, "User Story", "Specified"),
    wp(701, "User Story", "Specified", { parentId: 700 }),
    wp(702, "Task", "Done", { parentId: 701 }),
    wp(703, "Bug", "Open", { parentId: 701 }),
    wp(704, "User Story", "Specified", { parentId: 700 }),
    wp(705, "User Story", "Specified", { parentId: 704 }),
    wp(706, "User Story", "Specified", { parentId: 705 }),
    wp(707, "Task", "Done", { parentId: 706 }),
    wp(707, "Task", "Done", { parentId: 706 }), // duplicate record
    wp(708, "Task", "Open", { parentId: 705 }),
    wp(709, "Task", "Open", { parentId: 700 }),
    wp(710, "Task", "Cancelled", { parentId: 700 }),
    wp(720, "User Story", "Specified"),
    wp(721, "Task", "Cancelled", { parentId: 720 }),
    wp(722, "Bug", "Rejected", { parentId: 720 }),
  ]);
  const root = box(report, "story-700");
  assert.equal(root.total, 5, "T04/T06 unique eligible work across four levels");
  assert.equal(root.done, 2);
  assert.equal(root.cancelled, 1, "T07 cancelled reported, not counted");
  assert.equal(root.descendantStoryCount, 4, "T05 descendants at all depths");
  assert.equal(box(report, "story-705").parentStoryId, 704, "T05 level 3");
  assert.equal(box(report, "story-706").parentStoryId, 705, "T05 level 4");
  assert.deepEqual(report.issues.duplicateIds, [707], "T06 duplicate reported");
  const allCancelled = box(report, "story-720");
  assert.equal(allCancelled.progressPercent, null, "T08 all cancelled → N/A");
  assert.equal(allCancelled.state, "notBrokenDown");
  assert.equal(allCancelled.cancelled, 2);
}
{
  // T10 missing descendants, T11 cycle, T15 QC not overdue.
  const report = run([
    wp(800, "User Story", "Specified", { childIds: [801, 899] }),
    wp(801, "Task", "Open", { parentId: 800 }),
    wp(810, "User Story", "Specified", { parentId: 811 }),
    wp(811, "User Story", "Specified", { parentId: 810 }),
    wp(812, "Task", "Open", { parentId: 811 }),
    wp(820, "User Story", "Specified"),
    wp(821, "Bug", "Resolved", { parentId: 820, dueDate: "2026-06-01" }),
  ]);
  assert.equal(box(report, "story-800").missingChildren, 1, "T10 child link to an unloaded work package");
  assert.deepEqual(report.issues.cycleStoryIds, [810, 811], "T11 cycle reported");
  assert.equal(box(report, "story-810").parentStoryId, null, "T11 cycle members shown at the top");
  assert.equal(box(report, "story-810").total, 1, "T11 traversal terminates");
  assert.equal(box(report, "story-820").overdueCount, 0, "T15 QC work is not development-overdue");
}
{
  // D28: a finished child story outside the range stays under its listed parent, but is not listed itself.
  const report = run([
    wp(900, "User Story", "Specified"),
    wp(901, "Task", "Open", { parentId: 900 }),
    wp(910, "User Story", "Specified", { parentId: 900 }),
    wp(911, "Task", "Done", { parentId: 910 }),
  ], new Map([[911, done("2026-04-01T03:00:00Z")]]));
  const child = box(report, "story-910");
  assert.equal(child.listed, false, "D28 child finished before range is not listed");
  assert.deepEqual(box(report, "story-900").childStoryIds, [910], "D28 but kept as hierarchy context");
  assert.equal(report.summary.stories, 1, "D28 summary counts listed stories only");
}

// D37: the Epic battery agrees with the rack and unlocks into its top-level stories and Epic work.
{
  const report = run([
    wp(1000, "Epic", "In progress", { subject: "Checkout", dueDate: "2026-09-01" }),
    wp(1001, "Task", "Done", { parentId: 1000 }),
    wp(1010, "User Story", "Specified", { parentId: 1000 }),
    wp(1011, "Task", "Open", { parentId: 1010 }),
    wp(1020, "User Story", "Specified", { parentId: 1010 }),
    wp(1021, "Bug", "In Progress", { parentId: 1020 }),
  ], new Map([[1001, done("2026-06-05T03:00:00Z")]]));
  const group = report.groups.find((item) => item.key === "epic-1000")!;
  assert.equal(group.epic.kind, "epic");
  assert.equal(group.epic.id, 1000);
  assert.equal(group.epic.total, group.total, "D37 Epic battery total = rack total");
  assert.equal(group.epic.done, 1);
  assert.equal(group.epic.total, 3);
  assert.deepEqual(group.epic.childStoryIds, [1010], "D37 unlocks into top-level stories only");
  assert.deepEqual(group.epic.children.map((child) => child.id), [1001], "D37 Epic work is the Epic's direct work");
  assert.equal(group.epic.targetDate, "2026-09-01", "D37 Epic's own due date");
  assert.equal(group.epic.releaseStatus, "In progress");
  assert.equal(group.epic.descendantStoryCount, 2);
  assert.deepEqual(report.summary.work, { done: 1, total: 3, inQc: 0, progressPercent: 33 }, "D41 project roll-up = unique work of every group");
}
{
  // D41: the project roll-up counts each work package once across Epics and adds the QC credit.
  const report = run([
    wp(1100, "Epic", "New"),
    wp(1110, "User Story", "Specified", { parentId: 1100 }),
    wp(1111, "Task", "Resolved", { parentId: 1110 }),
    wp(1112, "Task", "Open", { parentId: 1110 }),
    wp(1200, "User Story", "Specified"),
    wp(1201, "Bug", "Open", { parentId: 1200 }),
  ]);
  assert.equal(report.summary.work.total, 3);
  assert.equal(report.summary.work.inQc, 1);
  assert.equal(report.summary.work.progressPercent, Math.round((QC_PROGRESS_CREDIT / 3) * 100));
}

// Created dates: every Epic, story and work item carries its own creation date; "No Epic" has none.
{
  const report = run([
    wp(700, "Epic", "New", { createdAt: "2026-02-01T08:00:00Z" }),
    wp(701, "User Story", "Specified", { parentId: 700, createdAt: "2026-02-03T08:00:00Z" }),
    wp(702, "Task", "Open", { parentId: 701, createdAt: "2026-02-05T08:00:00Z" }),
    wp(703, "User Story", "Specified", { createdAt: "2026-02-07T08:00:00Z" }),
    wp(704, "Bug", "Open", { parentId: 703, createdAt: "2026-02-09T08:00:00Z" }),
  ]);
  const epic = report.groups.find((group) => group.key === "epic-700")!.epic;
  assert.equal(epic.createdAt, "2026-02-01T08:00:00Z", "Epic created date");
  assert.equal(box(report, "story-701").createdAt, "2026-02-03T08:00:00Z", "story created date");
  assert.equal(box(report, "story-701").created[702], "2026-02-05T08:00:00Z", "work created date");
  assert.equal(epic.created[702], "2026-02-05T08:00:00Z", "Epic roll-up carries work created dates");
  assert.equal(report.groups.find((group) => group.key === "no-epic")!.epic.createdAt, null, "No Epic has no created date");
}

// D43: stories and work are ordered by created date, newest first, whatever their ids.
{
  const report = run([
    wp(800, "Epic", "New"),
    wp(801, "User Story", "Specified", { parentId: 800, createdAt: "2026-03-10T00:00:00Z" }),
    wp(802, "User Story", "Specified", { parentId: 800, createdAt: "2026-03-01T00:00:00Z" }),
    wp(803, "User Story", "Specified", { parentId: 800, createdAt: "2026-03-20T00:00:00Z" }),
    wp(811, "Task", "Open", { parentId: 801, createdAt: "2026-03-11T00:00:00Z" }),
    wp(812, "Bug", "Done", { parentId: 801, createdAt: "2026-03-15T00:00:00Z" }),
    wp(813, "Feedback", "Open", { parentId: 801, createdAt: "2026-03-12T00:00:00Z" }),
    wp(821, "Task", "Open", { parentId: 802 }),
    wp(831, "Task", "Open", { parentId: 803 }),
  ]);
  const group = report.groups.find((item) => item.key === "epic-800")!;
  assert.deepEqual(group.boxes.map((item) => item.id), [803, 801, 802], "D43 stories newest created first");
  assert.deepEqual(group.epic.childStoryIds, [803, 801, 802], "D43 Epic unlocks into newest stories first");
  assert.deepEqual(box(report, "story-801").children.map((item) => item.id), [812, 813, 811], "D43 work newest created first");
}

console.log("story map fixtures passed: counting, exclusions, states, release label, range inclusion, grouping, ordering, odd shapes, hierarchical roll-up (T03–T16), coverage, cycles, Epic batteries, project roll-up, created dates, newest-first ordering");
