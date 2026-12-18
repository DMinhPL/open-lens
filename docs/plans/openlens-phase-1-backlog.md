# OpenLens Phase 1 backlog: Daily Monitor and Phase 0 carry-overs

**Approved by the owner (Minh Pham) on 2026-12-17**, with all recommendations accepted. The Knowns tasks are labelled `phase-1`.
Sources:
- `docs/plans/OpenLens_Performance_Improvement_Plan.md`: §4 Phase 1, §7, §8 and §9.
- The P0-08 results in `docs/plans/openlens-phase-0-assessment.md`.
- The contract PC-1..PC-7 in `docs/plans/openlens-p0-03-reporting-contract-draft.md`.

## Owner decisions (2026-12-17)

| # | Decision |
|---|---|
| P1-D1 | "Accepted today" is shown as **unavailable** in v1. No final-acceptance milestone exists that is distinct from dev-complete. Revisit in Phase 4. |
| P1-D2 | "No status movement" uses a configurable threshold, **default 3 calendar days**. |
| P1-D3 | The member filter uses the **current assignee** in v1. Filtering by assignee at event time comes later. |
| P1-D4 | The Daily Monitor ships in increments. The snapshot KPIs and exceptions come first; event counts, newly overdue and the timeline follow. |
| P1-D5 | History loading reuses the existing in-memory cache, with about 240 GETs per project on PoPlay-CMS. A budget is set after Task 3 is measured. |
| P1-D6 | j9usgn is closed as merged into 3kltwb, which delivered the history wiring in P0-06/07. |

These were already settled in Phase 0 and are not re-opened:
- Started = first reaching In Progress.
- Dev handoff = Developed or Done for Task and User Story, and Resolved for Bug.
- On-time = first reaching the type's dev-complete status on or before `effectiveDeadline` (customField25 → dueDate).
- Day boundaries use Asia/Ho_Chi_Minh, with half-open intervals.
- Returns and rework = a backward CFD stage move, excluding Developed→In Reviewed re-checks (C5).
- Confirmed and Closed count as Completed.
- No parent/child rollup.
- Unknown or partial data is never shown as 0.

## Order

Knowns IDs: P1-01 OL-8576F0, P1-02 OL-N3R168, P1-03 OL-CCQB78, P1-04 OL-FPCADP, P1-05 OL-KK0X5J, P1-06 OL-MVG8QY, P1-07 OL-FBBX6P, P1-08 OL-Z7SR67, P1-09 OL-SWG7V8, P1-10 OL-5J54SR (history load performance, added 2026-12-18 after measuring a 23.6 s cold load).

The foundation tasks come first: P1-01 timezone, P1-02 Release Dev fallback, P1-03 history completion dating and events, P1-04 tests, P1-05 coverage UI. The Daily Monitor tasks follow: P1-06 KPIs and exceptions, P1-07 event counts, P1-08 newly overdue and no movement, P1-09 timeline, filter, drill-down and navigation.

**First increment:** P1-01 and P1-02, then P1-06.

## Known risks
- P1-01 changes day bucketing in `flow.ts`, which `computeCumulativeFlow` uses. GitNexus rates that function CRITICAL.
- P1-03 changes completion dating in callers in `stats.ts`, rated HIGH. The rule in `isWorkPackageCompleted` itself stays unchanged.
- Each increment needs a fresh `impact` run before editing. Each one is Dev self-verified, with no QC by owner override, and stays uncommitted on `main`.
