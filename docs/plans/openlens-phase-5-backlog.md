# OpenLens Phase 5 backlog: Delivery reliability and member detail (`/pm/members/[id]`)

**Approved by the owner (Minh Pham) on 2026-12-22**, with all recommendations accepted. The Knowns tasks are labelled `phase-5`.
Source: §4 Phase 5 of `docs/plans/OpenLens_Performance_Improvement_Plan.md`, drafted by BA from a live read-only probe on
PoPlay-CMS (2145). Lead corrections: deadline reconstruction already exists from Phase 1 (by field, with uncertain
evidence flagged), so the BA's ~36% text-match figure understates readiness; the 217 vs 300 work-package count is
OpenProject's default open-status filter, not a discrepancy.

## Live data availability (2145, 2026-12-22)

| Data | Finding |
|---|---|
| Deadline changes (Release Dev Date / due date) | 130 / 162 Task/Bug changed in 90 days |
| Actor on status changes | 536 / 536 |
| `responsible` set | 73 / 162 |
| Versions / sprints | 0 versions; 0 / 162 linked |
| Membership roles | Member 14, Leader 4, Project admin 2 (no functional roles) |
| Separate delivery / acceptance deadline | none |

## Owner decisions (2026-12-22)

| # | Decision |
|---|---|
| P5-D1 | Original committed deadline = the effective deadline reconstructed from history at work start (Phase 1 rule); where it cannot be determined, use the current deadline labelled **"On-time vs current deadline (proxy)"**, never mixed into the baseline rate. |
| P5-D2 | On-time **end-to-end** delivery is **unavailable** this phase (no separate delivery deadline). |
| P5-D3 | Planned vs completed is **deferred to Phase 6** (no sprint/version baseline). |
| P5-D4 | Member attribution uses the **owner at the event** (`ownerAt`) everywhere; actor is shown separately; reassignment after delivery does not move credit (T20, T21). |
| P5-D5 | **No role configuration** this phase (former P5-06 deferred): the member page shows the same neutral panels for every member; no role-specific views. |
| P5-D6 | Member detail is **Manager-only**, like the other `/pm` pages. |
| P5-D7 | Member quality ships with the confirmed-defect column **unavailable** (as P4-D4). |

Not re-opened: OD-3, C1, C4, C5, Asia/Ho_Chi_Minh half-open intervals, unknown never 0, counts = visible to the token,
no parent/child rollup, Task/Bug only for history metrics (P2-D5), calendar days, on-time = first reaching the type's
dev-complete status on/before the deadline through the end of its local day. Individual metrics are signals, not
judgments: show sample size and trends, never rankings or cross-member comparisons; no automatic HR decisions.

## Tasks (order)

| ID | Knowns | Task | Priority |
|---|---|---|---|
| P5-01 | OL-NRP0WF | `/pm/members/[id]` page shell, linked from Team breakdown (Manager-only) | P0 |
| P5-02 | OL-XETCCC | Member flow: WIP, stage age, cycle time, pending | P0 |
| P5-03 | OL-AYNZ4H | Member throughput under owner-at-event attribution | P0 |
| P5-04 | OL-7W50S8 | On-time development delivery and deadline slippage (baseline vs proxy) | P0 |
| P5-05 | OL-QVAAAH | Member quality (first-pass, rework, reopen) with defect column unavailable | P1 |
| P5-07 | OL-XDZ2NG | Team overview on-time and slippage summary on `/pm`, no member ranking | P1 |

P5-06 (role configuration) is deferred by P5-D5. **First increment:** P5-01 and P5-02. Rollback for every task is removing
the new route/section and its domain function; no shared rule or existing output changes.
