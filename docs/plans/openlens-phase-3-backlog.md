# OpenLens Phase 3 backlog: Workload and capacity (`/workload`)

**Approved by the owner (Minh Pham) on 2026-12-18**, with all recommendations accepted. The Knowns tasks are labelled `phase-3`.
Source: §4 Phase 3 of `docs/plans/OpenLens_Performance_Improvement_Plan.md`, drafted by BA from a live read-only coverage
probe on PoPlay-CMS (2145).

## Live data coverage (2145, 2026-12-18, 33 unfinished Task/Bug)

| Data | Coverage |
|---|---|
| Assignee | 30 / 33 |
| Priority | 33 / 33 (Low 17, Medium 12, High 4) |
| `estimatedTime` / `remainingTime` / `derivedRemainingTime` | 0 / 33 |
| `spentTime` > 0 | 12 / 33; project time entries readable (55) |
| Capacity source | none: `/users` 403; `/days` and memberships readable but hold no personal hours |

## Owner decisions (2026-12-18)

| # | Decision |
|---|---|
| P3-D1 (A) | **No capacity source this phase.** Capacity load is shown as "unavailable" with an explanatory warning (T17), never a percentage. A manual capacity table or OpenProject field needs a separate decision. |
| P3-D2 (B) | **Coverage label only** for remaining effort. A numeric figure appears automatically only for items with an estimate; never estimate − spent clamped to 0 (T19). |
| P3-D3 (C) | "All-type remaining" = **Task, Bug, User Story**; any other type is a separate "other types" count. |
| P3-D4 (D) | Unassigned work: **committed** = has an effective deadline or has started (past Backlog/Pending); **planned backlog** = no deadline and still in Backlog. |
| P3-D5 (E) | WIP and aging per member use the **current assignee** (same as P1-D3). |
| P3-D6 (F) | Capacity horizon is **deferred** until a capacity source is approved. |

Not re-opened: OD-3, OD-4, Testing → QC, Asia/Ho_Chi_Minh half-open intervals, unknown never 0, counts = visible to the
token, no parent/child rollup, P2-D3 aging 7/14, P2-D4 calendar days, P2-D7 WIP limits deferred. The legacy
"Remaining development workload" (`computeOpenTaskBugWorkload`) population stays exactly as is.

## Tasks (order)

| ID | Knowns | Task | Priority |
|---|---|---|---|
| P3-01 | OL-42590Q | All-type remaining next to the unchanged legacy workload (P3-D3) | P0 |
| P3-02 | OL-2SV088 | WIP per member, unassigned as its own row (P3-D5) | P0 |
| P3-03 | OL-SDE222 | Aging and overdue per member with as-of (closes the Phase 1 Team breakdown as-of limit) | P0 |
| P3-04 | OL-FKCNG8 | Priority load: unfinished by priority × type × deadline bucket | P0 |
| P3-05 | OL-G4DZBQ | Unassigned remaining: planned backlog vs committed (P3-D4) | P1 |
| P3-06 | OL-1M22WZ | Estimate coverage and remaining effort, never a silent 0 (P3-D2) | P1 |
| P3-07 | OL-ATKZG4 | Capacity load shown as unavailable with warning (P3-D1) | P2 |

**First increment:** P3-01 and P3-02. Rollback for every task is removing the new section and its query; no data or
schema migration.
