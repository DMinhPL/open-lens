import { getCfdStage } from "@/core/domain/cfd-stages";
import { isCompletedStatus, resolveCompletionDate } from "@/core/domain/completion";
import { isWithinDateRange } from "@/core/domain/date-range";
import { toMemberTicketRef } from "@/core/domain/pm-stats";
import { canBeOverdue, getStatusGroup } from "@/core/domain/status-groups";
import type { DateRange, MemberTicketRef, OpenProjectStatus, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { effectiveDeadline } from "@/core/domain/local-time";
import { getDeadlineUrgency } from "@/core/domain/work-package-filters";
import { isEpicType, isUserStoryType, toDevWorkType } from "@/core/domain/work-types";

/**
 * Story Map (parking lot diagram): one section per User Story, grouped by parent Epic. A story's
 * progress rolls up every unique Task/Bug/Feedback reachable through its child stories, count-weighted.
 * Spec: @doc/specs/2026-12-25/story-map-parking-lot-diagram (decisions D4–D10, D12, D14, D15, D17, D18, D25–D32).
 */

/** Section state; a section shows exactly one, chosen in the order of `STORY_BOX_STATES` (D10). */
export type StoryBoxState = "notBrokenDown" | "attention" | "complete" | "inProgress" | "notStarted";
export const STORY_BOX_STATES: readonly StoryBoxState[] = ["notBrokenDown", "attention", "complete", "inProgress", "notStarted"];

/**
 * `story`: a User Story. `epicWork`: Task/Bug/Feedback hanging directly under an Epic, with no story (D14).
 * `epic`: a whole Epic group as one battery that unlocks into its top-level stories (D37).
 */
export type StoryBoxKind = "story" | "epicWork" | "epic";

export interface StoryChildMix {
  task: number;
  bug: number;
  feedback: number;
}

export interface StoryBox {
  /** Stable key: `story-<id>`, `epic-work-<epicId>` or `group-<group key>`. */
  key: string;
  kind: StoryBoxKind;
  /** The story's id; for an `epicWork` or `epic` box, the Epic's id (0 for "No Epic"). */
  id: number;
  title: string;
  /** The story's own status (release status such as Ready to Demo); a label only, never part of progress (D9, D25). Null for `epicWork`. */
  releaseStatus: string | null;
  state: StoryBoxState;
  /** Done work in the roll-up: unique eligible work of this story and all its descendant stories (D8, D26). */
  done: number;
  /** Eligible work in the roll-up: unique Task/Bug/Feedback items, Cancelled and Rejected left out (D8, D26). */
  total: number;
  /** Cancelled / Rejected work in the roll-up: shown for reconciliation, never in `total` (D27). */
  cancelled: number;
  /** `total - done`. */
  remaining: number;
  /** Eligible work in QC (Resolved and other QC statuses): not done, but counted at `QC_PROGRESS_CREDIT` in the progress (D38). */
  inQc: number;
  /** Rolled-up eligible work that is development-overdue. */
  overdueCount: number;
  /** Rounded percentage (done + QC credit × in QC) ÷ total, or null (N/A) when nothing is eligible (D27, D38). */
  progressPercent: number | null;
  mix: StoryChildMix;
  /** yyyy-MM-dd: the story's due date, else the latest due date in its roll-up (D11). */
  targetDate: string | null;
  /** True when rolled-up work is overdue, or the target date has passed while the section is not complete. */
  overdue: boolean;
  /** ISO time the section became Complete: the latest verified completion in its roll-up (D15). Null unless Complete. */
  finishedAt: string | null;
  /** The story's own direct work (its slots). */
  children: MemberTicketRef[];
  /** Done / eligible counts of the direct work only. */
  direct: { done: number; total: number };
  /** Every eligible work item in the roll-up, for the opened crate. */
  work: MemberTicketRef[];
  /** Story id each `work` item sits directly under (this story's id for direct work). */
  workStory: Record<number, number>;
  /** Title of every story that owns an item of `work`. */
  storyTitles: Record<number, string>;
  /** Current assignee name by work id (empty = unassigned), for the crate's cards. */
  assignees: Record<number, string>;
  /** When the Epic or story was created (ISO); null for "No Epic". */
  createdAt: string | null;
  /** When each work item was created (ISO), by work id, for the crate's cards. */
  created: Record<number, string>;
  /** Parent User Story when it is loaded (null at the top, for Epic work, or when the parent link is part of a cycle). */
  parentStoryId: number | null;
  /** Direct child stories present in the same group, in section order (D28). */
  childStoryIds: number[];
  /** Direct child User Stories that are loaded. */
  childStoryCount: number;
  /** Every User Story below this one, at any depth. */
  descendantStoryCount: number;
  /** Child links (OpenProject `_links.children`) in the roll-up that point at work packages that were not loaded (D29). */
  missingChildren: number;
  /** The story's parent chain loops back to itself; it is shown at the top and reported (D30). */
  inCycle: boolean;
  /** Passes the range rule on its own (D6, D15). A non-listed story is kept only as a descendant of a listed one (D28). */
  listed: boolean;
}

export interface StoryMapGroup {
  /** `epic-<id>`, `outside-<id>` or `no-epic`. */
  key: string;
  /** Epic id (or the unloaded parent's id); null for "No Epic". */
  epicId: number | null;
  title: string;
  /** The parent is not among the loaded work packages, e.g. it belongs to another project (D18). */
  outsideProject: boolean;
  /** Listed story sections in the group (not counting the Epic-work section). */
  storyCount: number;
  completeCount: number;
  /** Roll-up over the unique work of the group's listed sections: each work package counted once (D12, D31). */
  done: number;
  total: number;
  inQc: number;
  progressPercent: number | null;
  /** Some roll-up in the group has missing children (D29). */
  missingChildren: number;
  /** Listed sections plus the non-listed descendants of listed stories (D28). Flat view shows `listed` ones only. */
  boxes: StoryBox[];
  /**
   * The Epic as one battery (D37): its roll-up is the group's unique work (same numbers as above), its child
   * stories are the group's top-level stories, its direct work is the Epic work.
   */
  epic: StoryBox;
}

export interface StoryMapSummary {
  /** Listed User Stories (D31). */
  stories: number;
  complete: number;
  attention: number;
  notBrokenDown: number;
  /** Project roll-up over every group's unique work, each work package once (D41): the reactor core's capacity. */
  work: { done: number; total: number; inQc: number; progressPercent: number | null };
}

export interface StoryMapIssues {
  /** Stories whose parent chain loops (D30). */
  cycleStoryIds: number[];
  /** Ids that arrived more than once; counted once (D31). */
  duplicateIds: number[];
}

export interface StoryMapReport {
  groups: StoryMapGroup[];
  summary: StoryMapSummary;
  issues: StoryMapIssues;
}

export interface StoryMapInput {
  workPackages: readonly WorkPackage[];
  range: DateRange;
  history?: StatusHistoryById;
  statuses?: OpenProjectStatus[] | null;
  /** "Today" for overdue checks; inject it so the result is deterministic. */
  asOf: Date;
}

const NO_EPIC_KEY = "no-epic";

function statusOf(wp: WorkPackage): string {
  return wp.statusLabel ?? wp.status;
}

/**
 * Share of a done item that a work item in QC counts for in the progress (D38): it is built and only waits
 * for verification, so it is almost done. Current status only: a later reopen simply moves it out of QC.
 */
export const QC_PROGRESS_CREDIT = 0.8;

/** Progress %: done items count fully, items in QC count `QC_PROGRESS_CREDIT`; null (N/A) with nothing eligible. */
function percent(done: number, total: number, inQc = 0): number | null {
  return total > 0 ? Math.round(((done + QC_PROGRESS_CREDIT * inQc) / total) * 100) : null;
}

function isPastDue(date: string | null, asOf: Date): boolean {
  return getDeadlineUrgency(date, false, 0, asOf) === "overdue";
}

function latest(values: readonly (string | null | undefined)[]): string | null {
  let max: string | null = null;
  for (const value of values) if (value && (max === null || value > max)) max = value;
  return max;
}

interface GroupRef {
  key: string;
  epicId: number | null;
  title: string;
  outsideProject: boolean;
}

const NO_EPIC: GroupRef = { key: NO_EPIC_KEY, epicId: null, title: "No Epic", outsideProject: false };

/**
 * The group a story belongs to: walk up through parent stories to the first Epic (D5, D14).
 * An unloaded parent becomes an "outside this project" group named from the child's `parentTitle` (D18).
 * A loop in the parent chain ends the walk at "No Epic" (D30).
 */
function groupForStory(story: WorkPackage, byId: ReadonlyMap<number, WorkPackage>): GroupRef {
  const seen = new Set<number>();
  let current = story;
  while (current.parentId !== undefined && !seen.has(current.id)) {
    seen.add(current.id);
    const parentId = current.parentId;
    const parent = byId.get(parentId);
    if (!parent) {
      return { key: `outside-${parentId}`, epicId: parentId, title: current.parentTitle?.trim() || `#${parentId}`, outsideProject: true };
    }
    if (isEpicType(parent.type)) return { key: `epic-${parent.id}`, epicId: parent.id, title: parent.subject, outsideProject: false };
    if (!isUserStoryType(parent.type)) return NO_EPIC;
    current = parent;
  }
  return NO_EPIC;
}

/** One eligible or cancelled work item, classified once with the canonical rules. */
interface WorkItem {
  wp: WorkPackage;
  /** Story (or Epic, for Epic work) it sits directly under. */
  ownerId: number;
  cancelled: boolean;
  done: boolean;
  started: boolean;
  /** In the QC stage: almost done (D38). */
  qc: boolean;
  ref: MemberTicketRef;
}

function classify(wp: WorkPackage, ownerId: number, input: StoryMapInput): WorkItem | null {
  if (!toDevWorkType(wp.type)) return null;
  const status = statusOf(wp);
  const cancelled = getCfdStage(status) === null; // Cancelled / Rejected: outside the count (D8)
  const group = getStatusGroup(status, input.statuses);
  const done = !cancelled && isCompletedStatus(status);
  const overdue = !cancelled && !done && canBeOverdue(group) && isPastDue(effectiveDeadline(wp), input.asOf);
  const qc = !cancelled && !done && getCfdStage(status) === "qc";
  return { wp, ownerId, cancelled, done, started: !cancelled && !done && group !== "open", qc, ref: { ...toMemberTicketRef(wp, input.statuses), overdue } };
}

interface Subtree {
  /** Work items by id: each work package once (D26, D31). */
  items: Map<number, WorkItem>;
  /** Descendant story ids (not the root). */
  stories: Set<number>;
  missingChildren: number;
}

/**
 * Everything reachable from a story through its child stories: their direct Task/Bug/Feedback
 * work, deduplicated by id. Work under a Task (sub-tasks) is not counted, as before (D4). The visited
 * set makes the walk terminate on a cyclic hierarchy (D30).
 */
function collectSubtree(rootId: number, work: ReadonlyMap<number, WorkItem>, childrenByParent: ReadonlyMap<number, readonly WorkPackage[]>, byId: ReadonlyMap<number, WorkPackage>): Subtree {
  const items = new Map<number, WorkItem>();
  const stories = new Set<number>();
  const visited = new Set<number>([rootId]);
  const stack = [rootId];
  let missingChildren = 0;
  while (stack.length > 0) {
    const storyId = stack.pop()!;
    for (const childId of byId.get(storyId)?.childIds ?? []) if (!byId.has(childId)) missingChildren += 1;
    for (const child of childrenByParent.get(storyId) ?? []) {
      const item = work.get(child.id);
      if (item) items.set(child.id, item);
      else if (isUserStoryType(child.type) && !visited.has(child.id)) {
        visited.add(child.id);
        stories.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return { items, stories, missingChildren };
}

interface Rollup {
  done: number;
  total: number;
  inQc: number;
  cancelled: number;
  overdueCount: number;
  started: boolean;
}

function rollup(items: Iterable<WorkItem>): Rollup {
  const result: Rollup = { done: 0, total: 0, inQc: 0, cancelled: 0, overdueCount: 0, started: false };
  for (const item of items) {
    if (item.cancelled) {
      result.cancelled += 1;
      continue;
    }
    result.total += 1;
    if (item.done) result.done += 1;
    if (item.qc) result.inQc += 1;
    if (item.started) result.started = true;
    if (item.ref.overdue) result.overdueCount += 1;
  }
  return result;
}

/** Newest first by created date (ISO timestamps compare as text), then by id, newest first (D43). */
export function byNewest(a: { createdAt: string | null; id: number }, b: { createdAt: string | null; id: number }): number {
  const left = a.createdAt ?? "";
  const right = b.createdAt ?? "";
  if (left !== right) return left < right ? 1 : -1;
  return b.id - a.id;
}

const newestWorkFirst = (a: WorkItem, b: WorkItem) => byNewest({ createdAt: a.wp.createdAt || null, id: a.wp.id }, { createdAt: b.wp.createdAt || null, id: b.wp.id });

function buildBox(
  base: Pick<StoryBox, "key" | "kind" | "id" | "title" | "releaseStatus" | "parentStoryId" | "inCycle" | "createdAt">,
  ownTargetDate: string | null,
  subtree: Subtree,
  storyTitle: (id: number) => string,
  input: StoryMapInput,
): StoryBox {
  const { history = new Map(), asOf } = input;
  const all = [...subtree.items.values()];
  const eligible = all.filter((item) => !item.cancelled);
  const directItems = eligible.filter((item) => item.ownerId === base.id);
  const total = rollup(all);
  const directRollup = rollup(directItems);

  const mix: StoryChildMix = { task: 0, bug: 0, feedback: 0 };
  const assignees: Record<number, string> = {};
  const created: Record<number, string> = {};
  const workStory: Record<number, number> = {};
  const storyTitles: Record<number, string> = {};
  for (const item of eligible) {
    const type = toDevWorkType(item.wp.type);
    mix[type === "Task" ? "task" : type === "Bug" ? "bug" : "feedback"] += 1;
    assignees[item.wp.id] = item.wp.assignee === "Unassigned" ? "" : item.wp.assignee;
    if (item.wp.createdAt) created[item.wp.id] = item.wp.createdAt;
    workStory[item.wp.id] = item.ownerId;
    storyTitles[item.ownerId] ??= item.ownerId === base.id ? base.title : storyTitle(item.ownerId);
  }

  const targetDate = ownTargetDate ?? latest(eligible.map((item) => item.wp.dueDate));
  const complete = total.total > 0 && total.done === total.total;
  const overdue = total.overdueCount > 0 || (!complete && isPastDue(targetDate, asOf));

  let state: StoryBoxState;
  if (total.total === 0) state = "notBrokenDown";
  else if (overdue) state = "attention";
  else if (complete) state = "complete";
  else if (total.done > 0 || total.started) state = "inProgress";
  else state = "notStarted";

  const finishedAt = complete ? latest(eligible.map((item) => resolveCompletionDate(item.wp, history).at)) : null;

  return {
    ...base,
    state,
    done: total.done,
    total: total.total,
    cancelled: total.cancelled,
    remaining: total.total - total.done,
    inQc: total.inQc,
    overdueCount: total.overdueCount,
    progressPercent: percent(total.done, total.total, total.inQc),
    mix,
    targetDate,
    overdue,
    finishedAt,
    children: [...directItems].sort(newestWorkFirst).map((item) => item.ref),
    direct: { done: directRollup.done, total: directRollup.total },
    work: [...eligible].sort(newestWorkFirst).map((item) => item.ref),
    workStory,
    storyTitles,
    assignees,
    created,
    childStoryIds: [],
    childStoryCount: 0,
    descendantStoryCount: subtree.stories.size,
    missingChildren: subtree.missingChildren,
    listed: true,
  };
}

/** Stories newest first by created date, then by id (D43, replacing D12's attention-then-target order). */
export function compareBoxes(a: StoryBox, b: StoryBox): number {
  return byNewest(a, b);
}

/**
 * Newest Epic first, "No Epic" last (D42, replacing D12's name order). OpenProject ids grow with creation, so the
 * Epic id orders by creation even for an Epic outside the project whose created date was never loaded.
 */
function compareGroups(a: StoryMapGroup, b: StoryMapGroup): number {
  const noEpic = Number(a.key === NO_EPIC_KEY) - Number(b.key === NO_EPIC_KEY);
  if (noEpic !== 0) return noEpic;
  return (b.epicId ?? 0) - (a.epicId ?? 0) || a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

/** A section is listed while unfinished, or when it finished inside the selected range (D6, D15). */
function isShown(box: StoryBox, range: DateRange): boolean {
  return box.state !== "complete" || isWithinDateRange(box.finishedAt, range);
}

/** Stories whose parent chain (through loaded stories) comes back to themselves (D30). */
function findCycles(stories: readonly WorkPackage[], byId: ReadonlyMap<number, WorkPackage>): Set<number> {
  const inCycle = new Set<number>();
  for (const story of stories) {
    const seen = new Set<number>([story.id]);
    let current = story;
    while (current.parentId !== undefined) {
      const parent = byId.get(current.parentId);
      if (!parent || !isUserStoryType(parent.type)) break;
      if (parent.id === story.id) {
        inCycle.add(story.id);
        break;
      }
      if (seen.has(parent.id)) break; // a loop above this story, not through it
      seen.add(parent.id);
      current = parent;
    }
  }
  return inCycle;
}

export function computeStoryMap(input: StoryMapInput): StoryMapReport {
  const { range } = input;
  // Each work package once; a later copy (fresher chunk) replaces an earlier one (D31).
  const byId = new Map<number, WorkPackage>();
  const duplicateIds = new Set<number>();
  for (const wp of input.workPackages) {
    if (byId.has(wp.id)) duplicateIds.add(wp.id);
    byId.set(wp.id, wp);
  }
  const workPackages = [...byId.values()];
  const childrenByParent = new Map<number, WorkPackage[]>();
  for (const wp of workPackages) {
    if (wp.parentId === undefined) continue;
    const list = childrenByParent.get(wp.parentId);
    if (list) list.push(wp);
    else childrenByParent.set(wp.parentId, [wp]);
  }

  // Work under a story or an Epic, classified once.
  const work = new Map<number, WorkItem>();
  for (const wp of workPackages) {
    const parent = wp.parentId === undefined ? undefined : byId.get(wp.parentId);
    if (!parent || !(isUserStoryType(parent.type) || isEpicType(parent.type))) continue;
    const item = classify(wp, parent.id, input);
    if (item) work.set(wp.id, item);
  }

  const storyWps = workPackages.filter((wp) => isUserStoryType(wp.type));
  const cycles = findCycles(storyWps, byId);
  const storyTitle = (id: number) => byId.get(id)?.subject ?? `#${id}`;
  const parentStoryOf = (wp: WorkPackage): number | null => {
    if (cycles.has(wp.id) || wp.parentId === undefined) return null;
    const parent = byId.get(wp.parentId);
    return parent && isUserStoryType(parent.type) ? parent.id : null;
  };

  const groups = new Map<string, StoryMapGroup>();
  const groupFor = (ref: GroupRef): StoryMapGroup => {
    let group = groups.get(ref.key);
    if (!group) {
      group = { ...ref, storyCount: 0, completeCount: 0, done: 0, total: 0, inQc: 0, progressPercent: null, missingChildren: 0, boxes: [], epic: undefined as unknown as StoryBox };
      groups.set(ref.key, group);
    }
    return group;
  };

  const storyBoxes = new Map<number, { box: StoryBox; items: Map<number, WorkItem>; group: GroupRef }>();
  for (const wp of storyWps) {
    const subtree = collectSubtree(wp.id, work, childrenByParent, byId);
    const box = buildBox(
      { key: `story-${wp.id}`, kind: "story", id: wp.id, title: wp.subject, releaseStatus: statusOf(wp) || null, parentStoryId: parentStoryOf(wp), inCycle: cycles.has(wp.id), createdAt: wp.createdAt || null },
      wp.dueDate || wp.derivedDueDate || null,
      subtree,
      storyTitle,
      input,
    );
    box.listed = isShown(box, range);
    storyBoxes.set(wp.id, { box, items: subtree.items, group: groupForStory(wp, byId) });
  }

  // A story is on the map when listed, or when an ancestor story is listed (hierarchy context, D28).
  const kept = new Map<number, boolean>();
  const isKept = (id: number): boolean => {
    const known = kept.get(id);
    if (known !== undefined) return known;
    const entry = storyBoxes.get(id);
    kept.set(id, false); // guards against loops while resolving
    const value = !!entry && (entry.box.listed || (entry.box.parentStoryId !== null && isKept(entry.box.parentStoryId)));
    kept.set(id, value);
    return value;
  };

  const groupItems = new Map<string, Map<number, WorkItem>>();
  const addItems = (key: string, items: Map<number, WorkItem>) => {
    let union = groupItems.get(key);
    if (!union) groupItems.set(key, (union = new Map()));
    for (const [id, item] of items) union.set(id, item);
  };

  for (const [id, { box, items, group: ref }] of storyBoxes) {
    if (!isKept(id)) continue;
    const group = groupFor(ref);
    group.boxes.push(box);
    if (!box.listed) continue;
    group.storyCount += 1;
    if (box.state === "complete") group.completeCount += 1;
    addItems(ref.key, items);
  }

  for (const wp of workPackages) {
    if (!isEpicType(wp.type)) continue;
    const items = new Map([...work.values()].filter((item) => item.ownerId === wp.id).map((item) => [item.wp.id, item]));
    if (items.size === 0) continue;
    const box = buildBox(
      { key: `epic-work-${wp.id}`, kind: "epicWork", id: wp.id, title: "Epic work (no story)", releaseStatus: null, parentStoryId: null, inCycle: false, createdAt: wp.createdAt || null },
      null,
      { items, stories: new Set(), missingChildren: 0 },
      storyTitle,
      input,
    );
    if (box.total === 0 || !isShown(box, range)) continue;
    const ref = { key: `epic-${wp.id}`, epicId: wp.id, title: wp.subject, outsideProject: false };
    groupFor(ref).boxes.push(box);
    addItems(ref.key, items);
  }

  const childStoryCounts = new Map<number, number>();
  for (const wp of storyWps) {
    const parentId = parentStoryOf(wp);
    if (parentId !== null) childStoryCounts.set(parentId, (childStoryCounts.get(parentId) ?? 0) + 1);
  }

  const ordered = [...groups.values()];
  for (const group of ordered) {
    const totals = rollup(groupItems.get(group.key)?.values() ?? []);
    group.done = totals.done;
    group.total = totals.total;
    group.inQc = totals.inQc;
    group.progressPercent = percent(totals.done, totals.total, totals.inQc);
    group.boxes.sort(compareBoxes);
    const inGroup = new Set(group.boxes.map((box) => box.id));
    for (const box of group.boxes) {
      if (box.kind !== "story") continue;
      const childBoxes = group.boxes.filter((other) => other.kind === "story" && other.parentStoryId === box.id);
      box.childStoryIds = childBoxes.map((child) => child.id);
      box.childStoryCount = childStoryCounts.get(box.id) ?? 0;
      if (box.parentStoryId !== null && !inGroup.has(box.parentStoryId)) box.parentStoryId = null; // parent not on the map: top level
    }
    // Top-level roll-ups cover everything below them, so their gaps are the rack's gaps.
    group.missingChildren = group.boxes.reduce((sum, box) => sum + (box.parentStoryId === null ? box.missingChildren : 0), 0);

    // The Epic battery (D37): built from the same unique items, so it always agrees with the rack numbers.
    const epicWp = group.epicId === null ? undefined : byId.get(group.epicId);
    const topStories = group.boxes.filter((box) => box.kind === "story" && box.parentStoryId === null);
    const epic = buildBox(
      {
        key: `group-${group.key}`,
        kind: "epic",
        id: group.epicId ?? 0,
        title: group.title,
        releaseStatus: epicWp ? statusOf(epicWp) || null : null,
        parentStoryId: null,
        inCycle: false,
        createdAt: epicWp?.createdAt || null,
      },
      epicWp ? epicWp.dueDate || epicWp.derivedDueDate || null : null,
      { items: groupItems.get(group.key) ?? new Map(), stories: new Set(group.boxes.filter((box) => box.kind === "story").map((box) => box.id)), missingChildren: group.missingChildren },
      storyTitle,
      input,
    );
    epic.childStoryIds = topStories.map((box) => box.id);
    epic.childStoryCount = topStories.length;
    group.epic = epic;
  }
  ordered.sort(compareGroups);

  const stories = ordered.flatMap((group) => group.boxes.filter((box) => box.kind === "story" && box.listed));
  const projectItems = new Map<number, WorkItem>();
  for (const items of groupItems.values()) for (const [id, item] of items) projectItems.set(id, item);
  const project = rollup(projectItems.values());
  return {
    groups: ordered,
    summary: {
      stories: stories.length,
      complete: stories.filter((box) => box.state === "complete").length,
      attention: stories.filter((box) => box.state === "attention").length,
      notBrokenDown: stories.filter((box) => box.state === "notBrokenDown").length,
      work: { done: project.done, total: project.total, inQc: project.inQc, progressPercent: percent(project.done, project.total, project.inQc) },
    },
    issues: { cycleStoryIds: [...cycles].sort((a, b) => a - b), duplicateIds: [...duplicateIds].sort((a, b) => a - b) },
  };
}
