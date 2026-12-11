# Plan: count only unfinished development work in the "Open Task and Bug workload" charts

Status: approved by Minh Pham on 2026-12-10 ("yes please go"). The optional "In QC" segment was not chosen; it is a follow-up.
Date: 2026-12-10
Related: [fix-team-breakdown-counts.md](fix-team-breakdown-counts.md), which defines the status groups used here.

## Problem

The Workload page ([app/(app)/workload/page.tsx](../../app/(app)/workload/page.tsx)) shows "Open Task and Bug workload … by assignee". For PoPlay-CMS on 10 Dec 2026, its bars add up to about 125. Duy (~41) and Minh (~39) look heavily loaded.

## Evidence

The page counts a Task/Bug as open when OpenProject's `isClosed` flag is false (`isClosedStatus`). On the live instance only Done and Cancelled are closed. The same filter, applied to the live PoPlay-CMS Task/Bug counts (`scripts/audit-burnup-cfd-live.mjs`, 2026-12-10):

| Status | Task/Bug | Counted today | Development work? |
|---|---:|---|---|
| Developed | 54 | yes | no: the Task is finished |
| Resolved | 36 | yes | no: fixed, waiting for QC |
| In Reviewed | 3 | yes | no: in QC |
| Open | 24 | yes | yes |
| In Progress | 4 | yes | yes |
| Pending | 3 | yes | yes (blocked) |
| Done, Cancelled | 89 | no | no |
| **Total** | | **124** (screenshot ≈ 125) | **≈ 31** |

## Findings

| # | Finding |
|---|---|
| W1 | Finished work counts as workload. Developed and Resolved are not `isClosed`, so 90 of 124 counted tickets (73%) are not development work in progress. |
| W2 | The result depends on whether the status list has loaded. Before it loads, `isClosedStatus` falls back to a name list that treats Developed and Resolved as closed. The same chart can show ~34, then 124. |
| W3 | The chart ignores the date range in the top bar (it's a current snapshot), and nothing says so. |
| W4 | The PM page's chart with the same title counts Tasks/Bugs in **every** status, including Done and Cancelled (`computeProjectManagerReport` passes all work packages). |

## Decisions

| ID | Decision |
|---|---|
| D1 | "Open workload" = Task/Bug whose status group is **open, pending or inProgress**: development not finished. This is the same rule as "can be overdue" (`canBeOverdue` in [status-groups.ts](../../core/domain/status-groups.ts)). |
| D2 | Both charts (the Workload page and the PM page) use **one** function, so they always agree. |
| D3 | `computeTaskBugWorkload` is **not changed** (GitNexus: HIGH, 2 callers). The new function filters, then calls it. |
| D4 | A note under the Workload page chart says it's a current snapshot that the date range doesn't change. The help text on the PM page chart states the rule. |

## Implementation

1. **Check script first:** `scripts/check-workload.ts`, run with `npx tsx scripts/check-workload.ts`. It must fail on today's code. Cases:
   - one Task per status: only Open, Pending, In Progress and Reopen are counted
   - Developed, Resolved, In Reviewed, Done and Cancelled are not counted
   - User Stories are never counted
   - the same result whether the status list is loaded or `null` (W2)
   - `computeProjectManagerReport(...).workload` equals the new function's result (W4)
   - members with nothing open are dropped
2. **New `core/domain/workload.ts`:**

   ```ts
   /** Task/Bug work a developer still has to do: status group open, pending or inProgress (development not finished). */
   export function isOpenDevelopmentWork(wp: WorkPackage, statuses: OpenProjectStatus[] | null | undefined): boolean;

   /** Open Task/Bug workload per group key, keeping only keys with open work. Used by the Workload page and the PM report. */
   export function computeOpenTaskBugWorkload(
     workPackages: WorkPackage[],
     groupBy: WorkloadGroupBy,
     initialKeys: Iterable<string>,
     statuses: OpenProjectStatus[] | null | undefined,
   ): TaskBugWorkloadEntry[];
   ```

3. **`app/(app)/workload/page.tsx`:**
   - Replace the `isClosedStatus` filter and the `computeTaskBugWorkload` call with `computeOpenTaskBugWorkload`.
   - Add the snapshot note (D4).
4. **`core/domain/pm-report.ts`:** `workload: computeOpenTaskBugWorkload(workPackages, "assignee", memberNames, statuses)`.
5. **`feature/pm/pm-page.tsx`:** update the chart's help text to say "Tasks and Bugs not yet finished by development: Open, Pending or In Progress. QC (Resolved, In Reviewed) and finished work are excluded."

## What this affects (GitNexus, 2026-12-10)

| Symbol | Risk | Notes |
|---|---|---|
| `computeTaskBugWorkload` | HIGH | Not changed. Its 2 callers move to the new function. |
| `computeProjectManagerReport` | HIGH | Flows: `pm-report` GET, `pm-report-stream` GET and `buildReport`. Only the `workload` field changes. |
| Workload page | Client page | The workload chart only. |

## Regression risks

- **The bars shrink a lot.** For PoPlay-CMS, from ~124 to ~31. Tell the team that the old numbers included finished and QC work.
- **QC load is no longer visible** on this chart. The optional "In QC" segment (follow-up 1) would bring it back without inflating developer bars.
- `isClosedStatus` is still used by the Tickets and Gantt pages; their meaning is unchanged.

## Acceptance criteria

- [ ] Both workload charts count only Task/Bug in Open, Pending or In Progress (including Reopen and New), and agree with each other.
- [ ] The result doesn't change when the OpenProject status list loads.
- [ ] The Workload page says the chart is a current snapshot and ignores the date range.
- [ ] `scripts/check-workload.ts` fails before the change and passes after; `tsc --noEmit` and eslint on the changed files pass; `detect_changes` shows only the expected symbols.

## Follow-ups

1. An optional "In QC" segment (Resolved, In Reviewed) on the workload bars.
2. ~~A click-through from a bar to its tickets, like the Team breakdown drill-down.~~ Done 2026-12-10 at Minh Pham's request:
   - `computeOpenTaskBugWorkload` attaches `tickets` to each entry, built with `toMemberTicketRef` from `pm-stats.ts`.
   - `WorkloadChart` takes `onSegmentClick(entry, "task" | "bug")`.
   - Both pages open `MemberTicketsDialog`, e.g. "Duy Tran Khanh · Open bugs (22)".
   - `scripts/check-workload.ts` checks that each segment's list matches its count.
