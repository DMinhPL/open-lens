# OpenLens Phase 4 backlog: Quality analytics (`/pm/quality`)

**Approved by the owner (Minh Pham) on 2026-12-18**, with all recommendations accepted. The Knowns tasks are labelled `phase-4`.
Source: §4 Phase 4 of `docs/plans/OpenLens_Performance_Improvement_Plan.md`, drafted by BA from a live read-only probe on
PoPlay-CMS (2145). Lead corrected one BA claim: time is logged (55 time entries, Phase 3); rework hours are blocked
because logged hours carry no rework classification, not because no time is logged.

## Live data availability (2145, 2026-12-18)

| Data | Finding |
|---|---|
| Bug → originating ticket link | 0 of 5 sampled Bugs carry any relation (small sample; consistent with C4: bugs are created as new Bug tickets) |
| Environment (`customField8`) | filled on 0 / 88 Bugs |
| Severity (`customField26`) | filled on 2 / 88 Bugs |
| Status history (QC entry, returns, reopens) | available for Task/Bug through the existing history path |

## Owner decisions (2026-12-18)

| # | Decision |
|---|---|
| P4-D1 | QC pass / return per type uses the approved PC-1 mapping: Task pass = In Reviewed → Done; Bug pass = Resolved → Confirmed; a backward CFD move off QC is a return. Developed → In Reviewed stays a re-check (C5). |
| P4-D2 | First-pass cohort = items whose first QC decision falls in the range, first decision only; items that entered QC within the last **7 days** of the as-of are immature and excluded with a visible count. |
| P4-D3 | Reopen follow-up window **14 days**, configurable; completions younger than the window are an immature cohort, disclosed (T30). |
| P4-D4 | Confirmed defect rate, escaped defect rate and rework effort ratio are **out of scope** for Phase 4 and shown as "unavailable". New OpenProject fields/relations are a separate request to the OpenProject admin. |
| P4-D5 | Severity is not used (2 / 88 filled); bug backlog is shown by **priority**. |
| P4-D6 | Bug resolution milestone = **final completion** (Confirmed/Closed per OD-3, Phase 1 completion rule), not Resolved. |
| P4-D7 | **Task/Bug only**; User Story quality metrics are "not covered" (as P2-D5). |

Not re-opened: OD-3, C1 Testing → QC, C4, C5, returns = backward CFD stage move excluding C5, Asia/Ho_Chi_Minh half-open
intervals, unknown never 0, counts = visible to the token, no parent/child rollup, calendar days. A return is a workflow
signal, not proof of a defect; nobody is blamed by assignee or actor (T21, T22).

## Tasks (order)

| ID | Knowns | Task | Priority |
|---|---|---|---|
| P4-01 | OL-M4GY6F | `/pm/quality` page shell; pending cards show "unavailable — pending" | P0 |
| P4-02 | OL-MH9H0T | Weekly Bug inflow and current Bug backlog by priority | P0 |
| P4-03 | OL-3AJR3T | Bug resolution count, lead time and cycle time (P4-D6) | P0 |
| P4-04 | OL-9HKXJF | Rework rate (distinct items) and rework frequency (events) | P0 |
| P4-05 | OL-MD5FDD | First-pass acceptance / return rate (P4-D1, P4-D2) | P0 |
| P4-06 | OL-KN86PC | Reopen rate with 14-day follow-up window (P4-D3) | P0 |
| P4-07 | OL-C265DJ | Defect attribution metrics shown as unavailable with reason (P4-D4) | P1 |

**First increment:** P4-01 and P4-02. Rollback for every task is removing the new route section and its domain function;
no shared rule or existing output changes.
