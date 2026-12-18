# OpenLens Phase 2 backlog: Flow analytics (`/pm/flow`)

**Approved by the owner (Minh Pham) on 2026-12-18**, with all recommendations accepted. The Knowns tasks are labelled `phase-2`.
Source: §4 Phase 2 of `docs/plans/OpenLens_Performance_Improvement_Plan.md`. The BA proposal was corrected by Lead on D6.

## Owner decisions (2026-12-18)

| # | Decision |
|---|---|
| P2-D1 | Show **both** lead time and cycle time. The existing "Cycle time" chart (created → completion) is renamed **Lead time**, and a true cycle-time chart is added. |
| P2-D2 | WIP and cycle time end at **final completion** (Done/Developed/Confirmed/Closed, OD-3), consistent with Burnup/CFD. |
| P2-D3 | Aging thresholds use a **configurable fixed default** (7 / 14 calendar days). P85-from-history is a follow-up once samples suffice. |
| P2-D4 | **Calendar days** only. A working-day view is deferred. |
| P2-D5 | **Task/Bug only.** User Story flow metrics are labelled "not covered" (no extra ~160 requests). |
| P2-D6 | Cycle time = first observed In Progress → the completion date from the Phase 1 rule (first transition of the final uninterrupted completed run). Reopened time is therefore included, and a ticket counts once. |
| P2-D7 | WIP limits are **out of scope** for Phase 2. Blocked work is not ready: there is no blocker status or relation data. |

These were settled earlier and are not re-opened:
- OD-3 Completed set; Testing → QC; returns exclude C5 re-checks.
- Asia/Ho_Chi_Minh, half-open intervals.
- Unknown or partial data is never shown as 0.
- Counts are work visible to the token; the history cache is per user.
- History is loaded for Task/Bug only.

## Tasks (order)

| ID | Knowns | Task | Priority |
|---|---|---|---|
| P2-01 | OL-M6A52K | Rename the existing chart to Lead time and add a true Cycle time chart (P2-D1) | P0 |
| P2-02 | OL-4KFWF6 | Current WIP KPI with stage and member breakdown | P0 |
| P2-03 | OL-P27FYF | Stage age and work-item age (aging table) | P0 |
| P2-04 | OL-RDQHM1 | Time in status: median and P85 per stage, repeat visits included | P0 |
| P2-05 | OL-9A4KGW | Cycle-time distribution: scatter, P50/P85, sample size | P0 |
| P2-06 | OL-2NSB58 | Throughput, inflow vs outflow, reopened and cancelled shown separately | P0 |
| P2-07 | OL-ZFR5GR | Net backlog movement, reconciled with the CFD | P1 |
| P2-08 | OL-XREKX6 | Pending duration (not blocked time) | P1 |

**First increment:** P2-01 and P2-02.

## Housekeeping (2026-12-18)

Four pre-Phase-0 tasks were triaged and closed: OL-N525C8, OL-HWBMAB, qg86la and 1c0dul. Their work is committed (cead84c, f12aec4, 7c59bcb), and their remaining verification items are covered by the Phase 0/1 regression.
