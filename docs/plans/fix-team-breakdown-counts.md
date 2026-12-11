# Plan: make the Team breakdown table count tickets the way the team works

Status: proposed, waiting for Minh Pham's approval. No code has changed.
Date: 2026-12-10
Related: [burnup-cfd-reconciliation.md](burnup-cfd-reconciliation.md) and [cfd-stage-mapping.md](cfd-stage-mapping.md), which define the same status groups for the charts; OL-HWBMAB (definition of "Open"); audit section 2.2.

## Problem

The Team breakdown table ([member-breakdown-table.tsx](../../feature/pm/components/member-breakdown-table.tsx)) on the Project Manager page shows, per member: Tasks, Bugs, Open, Closed, Overdue and Total. The values come from `computeMemberWorkload` in [pm-stats.ts](../../core/domain/pm-stats.ts). The summary cards above it (Open tickets, Overdue tickets, Completion rate) come from `computeProjectOverview` in the same file.

The arithmetic is right, but three columns don't measure what their labels suggest.

## Reproduction

Five made-up tickets for one member were run through the real `computeMemberWorkload`. Each status is closed or not as on the live instance: Done and Cancelled are closed; Developed and Resolved are not.

| Ticket | Status | Release Dev Date |
|---|---|---|
| Task | Developed (finished) | 1 Nov, passed |
| Bug | Resolved (waiting for QC) | 1 Nov, passed |
| Task | Cancelled | 1 Nov, passed |
| Task | In Progress | none |
| User Story | Open | none |

| Column | Shown | Correct under the team's workflow |
|---|---:|---:|
| Tasks / Bugs | 3 / 1 | 3 / 1, plus 1 other type |
| Open | 1 (the User Story) | 1, labelled as any type |
| Closed | 1 (the **Cancelled** task) | Done 1 (the **Developed** task); Cancelled 1 in its own column |
| Overdue | **2** (the finished Developed task and the Resolved bug) | **0** |
| Total | 5 | 5 |

## Root causes

| # | Column | Cause |
|---|---|---|
| F1 | **Overdue** (also the "Overdue tickets" card) | "Not overdue" depends on OpenProject's `isClosed` flag, which is false for Developed and Resolved. The Release Dev Date is the date work should be ready for development ([GLOSSARY.md](../../GLOSSARY.md)). Once development is finished, that date has been met, yet the ticket stays overdue for ever. PoPlay-CMS has 54 Developed and 36 Resolved Task/Bug, which is likely most of the 130 overdue. |
| F2 | **Closed** (also the "Completion rate" card) | `isClosed` counts **Cancelled** (dropped work) and misses **Developed** (how a Task finishes). |
| F3 | Open / Closed / Total | Each ticket isn't in exactly one status column. In-progress, QC, Developed and Pending tickets appear in no status column, so Open + Closed ≠ Total. |
| F4 | Tasks / Bugs / Total | Total counts every type (User Story, Epic…), but only Tasks and Bugs have a column, so Tasks + Bugs ≠ Total. |

Not bugs, kept as they are:

- Members with no tickets are hidden (`totalCount > 0` in [pm-report.ts](../../core/domain/pm-report.ts)).
- Assignees who aren't current members get their own row.
- The "Unassigned" row.

## Decisions

| ID | Decision | By |
|---|---|---|
| D1 | Tickets that have reached QC (Resolved, In Reviewed…) are **not overdue**: development is finished. | Minh Pham, 2026-12-10 |
| D2 | The table keeps **every type**. Columns: Tasks, Bugs and **Other**, so Tasks + Bugs + Other = Total. | Minh Pham, 2026-12-10 |
| D3 | Cancelled and Rejected get **their own column**. | Minh Pham, 2026-12-10 |
| D4 | Every ticket falls in **exactly one status column**: Open, Pending, Active, Done or Cancelled. They add up to Total. | Plan |
| D5 | "Open" keeps its current meaning, status "Open" (OL-HWBMAB). "New" joins it; live PoPlay-CMS has none. | Plan, following OL-HWBMAB |
| D6 | "Done" and "Cancelled" follow the **same status groups as the CFD** (`CFD_STAGES`). OpenProject's `isClosed` is used only for status names not in the lists. | Plan |
| D7 | Completion rate = Done ÷ (Total − Cancelled). It shows "—" when that is 0. | Plan |
| D8 | For a User Story, **Deployed Live** is the only finished status (besides the shared Done, Confirmed and Closed). | Minh Pham, 2026-12-10 |
| D9 | User Story **In Specification, Specified and Ready** count as **Open**: not started, so they can be overdue. | Minh Pham, 2026-12-10 |

## Status groups

A new module, `core/domain/status-groups.ts`, maps a status name to one group. The Task/Bug statuses come from `CFD_STAGES`, so the table and the charts can't drift apart. User Story statuses are added here, because the CFD (Task/Bug only) doesn't list them.

| Group | Column | Statuses | Can be overdue? |
|---|---|---|---|
| `open` | Open | Open, New. User Story: In Specification, Specified, Ready | Yes |
| `pending` | Pending | Pending, On hold | Yes |
| `inProgress` | Active | In Progress, Developing, Reopen | Yes |
| `review` | Active | Task/Bug: Resolved, In Reviewed, In Review, Need to Review, Reviewed. User Story: Ready to Demo, Deployed Demo, Ready to SAT, Done SAT, Confirmed, Deploying, Ready to Live | **No** (D1) |
| `done` | Done | Developed, Done, Confirmed, Closed, Deployed Live | No |
| `cancelled` | Cancelled | Cancelled, Rejected | No |

Fallback for a status in no list: `done` if OpenProject's `isClosed` is true, otherwise `inProgress`. Every status in the live PoPlay-CMS Task/Bug data is listed.

Notes:

- **Deployed Live** is the only finished status for a User Story (D8).
- **In Specification, Specified and Ready** count as Open: development hasn't started, so they can be overdue (D9).
- **Confirmed** is Done for Bugs (the team's workflow). It is also a User Story acceptance status, so it is Done for every type.

```ts
export type StatusGroup = "open" | "pending" | "inProgress" | "review" | "done" | "cancelled";

export function getStatusGroup(statusName: string, statuses: OpenProjectStatus[] | null | undefined): StatusGroup;

/** Overdue only before development is finished (D1). */
export function canBeOverdue(group: StatusGroup): boolean {
  return group === "open" || group === "pending" || group === "inProgress";
}
```

## Implementation

**Before you start:** `pm-stats.ts`, `member-breakdown-table.tsx` and `pm-report-stream/route.ts` hold **staged, uncommitted OL-HWBMAB changes**. Commit OL-HWBMAB first, then do this as its own change.

### Step 1: regression check first (`scripts/check-member-breakdown.ts`)

The repo has no test runner. The script runs with `npx tsx scripts/check-member-breakdown.ts` and exits 1 on failure. Run it before step 2 and see it fail.

| Case | Fixture | Expected |
|---|---|---|
| Reproduction | The five tickets above | Tasks 3, Bugs 1, Other 1; Open 1, Active 2, Done 1, Cancelled 1; Overdue 0; Total 5 |
| D1 | Resolved and In Reviewed Bugs, Release Dev Date passed | Overdue 0 |
| F1 | Open, Pending and In Progress tickets, Release Dev Date passed | Overdue 3 |
| Fallback | Release Dev Date empty, due date passed | Uses the due date (the current rule) |
| No deadline | No dates | Not overdue |
| Unknown status | Name in no list, `isClosed` true / false | Done / Active (can be overdue) |
| User Story | Ready to SAT; Deployed Live; Specified with Release Dev Date passed | Active (not overdue); Done; Open and overdue |
| Invariants | All fixtures, several members + Unassigned | Per row: Tasks + Bugs + Other = Total; Open + Pending + Active + Done + Cancelled = Total; Overdue ≤ Open + Pending + Active. Sum over rows = the overview totals. |
| Completion rate | All Cancelled; empty list | `null` ("—"), never NaN |

### Step 2: status groups (`core/domain/status-groups.ts`, new)

Add `getStatusGroup` and `canBeOverdue` as above. Build the Task/Bug part from `CFD_STAGES`:

| CFD stage | Status group |
|---|---|
| backlog | open |
| pending | pending |
| inProgress | inProgress |
| qc | review |
| done | done |
| Excluded (Cancelled, Rejected) | cancelled |

Add the User Story lists on top. Lookups are case-insensitive, as in the CFD.

### Step 3: types (`core/domain/types.ts`)

`MemberWorkloadStat`:

- add `otherTypeCount`, `pendingCount`, `activeCount`, `doneCount` and `cancelledCount`
- remove `closedCount`
- keep `taskCount`, `bugCount`, `openCount`, `overdueCount` and `totalCount`

`ProjectOverviewStats`:

- replace `closedCount` with `doneCount` and `cancelledCount`
- `completionRate: number | null`

Run `grep closedCount` before removing it; every reader must move to `doneCount`.

### Step 4: counting (`core/domain/pm-stats.ts`)

- `computeMemberWorkload`, for each ticket:
  - `group = getStatusGroup(statusLabel ?? status, statuses)`
  - increment the matching status count (`review` and `inProgress` both go to `activeCount`)
  - increment the type count (task, bug or other)
  - count it overdue when `canBeOverdue(group) && isOverdue(wp)`
- `computeProjectOverview`: the same rules, plus `completionRate = (total - cancelled) === 0 ? null : Math.round(done / (total - cancelled) * 100)`.
- `isOverdue` keeps its deadline rule: Release Dev Date first, then the due date. It stops taking a `closed` argument; `canBeOverdue` decides that now.
- `isClosedStatus` is no longer imported here. It stays in use elsewhere (Tickets, Gantt, Workload pages).

### Step 5: table and cards (`member-breakdown-table.tsx`, `pm-page.tsx`)

- **Columns:** Member | Tasks | Bugs | Other | Open | Pending | Active | Done | Cancelled | Overdue | Total.
  - Group the headers into two bands, "By type" and "By status", so the 10 numbers are readable.
  - Keep the table horizontally scrollable on narrow screens.
- **Header help:** a short legend explaining that the two bands each add up to Total, that "Active" covers In Progress and QC/acceptance, and that "Open" also includes User Stories still in specification (In Specification, Specified, Ready).
- **"Completion rate" card:** shows "—" when `null`. Its help text: "Done ÷ (all tickets − cancelled)".
- **"Overdue tickets" card:** help text: "Past Release Dev Date (or due date) and development not yet finished".

### Step 6: click a number to see its tickets (added 2026-12-10, approved by Minh Pham)

The Tickets page can't serve as the drill-down: it loads only the signed-in user's own tickets and filters by created date. Instead, the table opens a list in place.

- **Data** (`types.ts`, `pm-stats.ts`): each `MemberWorkloadStat` carries `tickets: MemberTicketRef[]`:

  ```ts
  export interface MemberTicketRef {
    id: number;
    subject: string;
    type: string;
    status: string;
    deadline: string | null; // Release Dev Date, or the due date when that is empty
    typeColumn: "task" | "bug" | "other";
    statusColumn: "open" | "pending" | "active" | "done" | "cancelled";
    overdue: boolean;
  }
  ```

  The columns are worked out in `computeMemberWorkload`, alongside the counts, so the list always matches the number. That's about 40 KB more for PoPlay-CMS's 361 tickets.
- **UI** (`member-breakdown-table.tsx`, new `member-tickets-dialog.tsx`):
  - Every non-zero number is a button.
  - Clicking it opens a dialog titled e.g. "Nam · Active (12)" that lists ticket #, subject (linking to OpenProject), type, status and deadline, with overdue tickets highlighted.
  - Zero counts stay plain text.
- **Check:** in `scripts/check-member-breakdown.ts`, every count must equal the number of tickets whose column matches.

## What this affects (GitNexus, 2026-12-10)

| Symbol | Risk | Flows |
|---|---|---|
| `computeMemberWorkload` | HIGH | 3: `pm-report` GET, `pm-report-stream` GET and `buildReport` |
| `computeProjectOverview` | HIGH | The same 3 |
| `MemberWorkloadStat`, `ProjectOverviewStats` | Check before editing | Readers of `closedCount` (grep) |
| `isClosedStatus`, `getDeadlineUrgency` | Not changed | Still used by Tickets, Gantt, Workload and Dashboard |

All affected flows build the PM report, which is the intended change.

## Regression risks

- **The numbers change, and people will notice:**
  - **Overdue drops a lot:** Developed and Resolved tickets stop counting.
  - **"Closed" becomes "Done":** Developed counts, Cancelled moves to its own column.
  - **Completion rate changes:** for PoPlay-CMS it should rise, since 54 Developed tickets now count.

  Tell the team before release, as these numbers may be used in reviews (audit section 8).
- **Wider table**, from 6 to 10 number columns. Mobile depends on horizontal scroll.
- **Other pages still use `isClosedStatus`** for "closed": Tickets, Gantt, the Workload page and the Dashboard's own counts. They keep the old meaning until a follow-up moves them to status groups.
- **The Open column now includes User Stories at In Specification, Specified or Ready** (D9). The Open column and the "Open tickets" card can then disagree, because the card counts status "Open" only (OL-HWBMAB). The step 5 help text says so.

## Verification

- `npx tsx scripts/check-member-breakdown.ts` passes (it failed before step 2).
- `npx tsc --noEmit` passes.
- `pnpm exec eslint` passes on the changed files.
- GitNexus `detect_changes` shows only the PM report symbols and flows above.
- Live, on PoPlay-CMS:
  - every row's status columns and type columns each add up to Total
  - the rows add up to the cards
  - Overdue is clearly below 130, with no Developed or Resolved ticket counted

## Acceptance criteria

- [ ] Every ticket appears in exactly one type column (Tasks, Bugs, Other) and one status column (Open, Pending, Active, Done, Cancelled); each set adds up to Total.
- [ ] Developed, Done, Confirmed, Closed and Deployed Live count as Done; Cancelled and Rejected count as Cancelled.
- [ ] Tickets in QC or later (Resolved, In Reviewed, acceptance and release statuses) and finished or cancelled tickets are never overdue.
- [ ] The Open tickets card keeps the OL-HWBMAB meaning (status Open). The Open column adds New and the User Story statuses In Specification, Specified and Ready (D9), and its help text says so.
- [ ] Completion rate = Done ÷ (Total − Cancelled), shown as "—" when undefined.
- [ ] Clicking any non-zero number in the table lists exactly the tickets it counts, each linking to OpenProject.
- [ ] The check script, `tsc --noEmit` and eslint pass; `detect_changes` shows only the expected symbols.

## Out of scope: follow-ups

1. **"Open Task and Bug workload" chart:** it counts Tasks/Bugs in any status (`computeTaskBugWorkload`, audit section 2.2). It should count only non-finished tickets, using `canBeOverdue`-style groups, or be relabelled.
2. **Move the Tickets, Gantt, Workload and Dashboard "closed" checks onto `getStatusGroup`**, so every page means the same by "done".
3. **Timezone:** `getDeadlineUrgency` builds "today" from local date parts but compares it to UTC deadlines. Use the project timezone (Asia/Ho_Chi_Minh).
