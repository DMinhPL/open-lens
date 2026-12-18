# OpenLens Phase 1 results

Date: 2026-12-18  
Scope: P1-01 through P1-10 closeout verification (PoPlay-CMS project 2145)

## Delivered

- P1-01/P1-02: Asia/Ho_Chi_Minh local-day and deadline boundaries; Release Dev Date fallback to due date.
- P1-03: history-derived completion dates and shared normalized daily events.
- P1-03: history-derived completion dates and shared normalized daily events. A completion is dated by the first transition of the final unbroken run of completed statuses. Live throughput: 79 → 13 on 2026-12-08 and 37 → 16 on 2026-12-09.
- P1-04: unwired `lifecycle.ts` (lead/cycle time, stage residence, stage age, owner at event). Fixtures T09–T12 and T20.
- P1-05: history coverage badges on PM charts, and "estimated" labels on Dashboard charts and on fallback completion dates.
- P1-06: Daily Monitor v1 at `/pm/daily`: snapshot KPIs, due/overdue exceptions, Accepted today shown as unavailable (P1-D1).
- P1-07: Started, Dev handoffs, Returned and Reopened as separate counts, each with distinct tickets vs events, actor vs assignee, and not-covered.
- P1-08: newly overdue (deadline reconstructed from history) and no status movement (3 calendar days, configurable).
- P1-09: movements timeline, prev/next/today navigation, a rolling 7-day series from one history load, and drill-down reconciliation. Two defects were found and fixed along the way:
  - The status-history cache is now keyed per user (instance + SHA-256 of the credential), so one user's cached history can't be served to another.
  - `normalizeActivities` now reads every activity detail. Live: 771/771 status events, and not covered went from 13 to 0.
- P1-10: history fetch concurrency raised from 4 to 6 (cold load about 23.6 s → about 19.2 s). The "skip tickets unchanged before the window" idea was rejected: the live exactness check failed for Daily no-movement, so it was reverted.

All tasks were Dev self-verified with no independent QC, by owner override. Phase 1 decisions P1-D1..D6 are in `openlens-phase-1-backlog.md`.

## Live verification (GET-only, counts only)

Project 2145, 90-day PM window 2026-09-20 through 2026-12-18:

- History coverage: 242/242 Task/Bug tickets loaded; empty, denied, failed and aborted: 0.
- Burnup/CFD reconciliation: 90 days, Burnup completed vs CFD Done mismatches: 0.
- Weekly throughput completed counts: 0, 0, 0, 0, 9, 24, 16, 19, 22, 5, 17, 15, 50.
- Completion fallback count: 119.
- Normalized status events: 785; parser status transitions: 785; difference: 0.

Daily Monitor counts:

- 2026-12-18: newly overdue 2 (history-backed deadline evidence 2), no status movement 21, not covered 0.
- 2026-12-09: newly overdue 0, no status movement 2, not covered 0.

The live check made 242 activity requests and completed in approximately 34 seconds on this run. No activity payloads or credentials were printed.

## Dummy mode and HTTP smoke

Dummy Daily Monitor now visibly reports `Dummy data — history unavailable` and marks history-dependent KPI values unavailable; it does not fabricate status history. HTTP smoke against the already-running local server returned 200 for `/pm`, `/pm/daily`, and `/dashboard`, with no `Internal Server Error` marker. This was an HTML/request smoke only, not visual or browser verification.

## Regression evidence and known limits

- `npx tsc --noEmit`: pass.
- `pnpm build`: pass.
- `pnpm lint`: only the three approved `.gitnexus/run.cjs` `no-require-imports` errors.
- Every `scripts/check-*.ts` ran under default TZ and `TZ=UTC`; all passed except `check-history-performance.ts` (exit 2 in both environments). Its live output reports 242 excluded daily-history items in the comparison scenario and expected exactness differences when that history is skipped; this remains a known performance/regression-tool limitation, not a silently ignored failure.
- Fresh GitNexus index: 1,993 nodes, 4,957 edges, 163 flows. `detect-changes --scope all`: 22 files, 95 symbols, 75 affected processes, risk critical, partial false, truncated false.
- Cold PM/history load is approximately 19 seconds in the performance check (the full live smoke above was approximately 34 seconds including the complete daily verification).
- The existing “Cycle time” chart currently shows lead time (creation to completion); owner decision pending before renaming or changing its contract.
- Team breakdown overdue has no as-of timestamp yet.
- UI has not been browser/visual verified.

**Phase 1 signed off by the owner (Minh Pham) on 2026-12-18.** The browser/visual check is still outstanding and recommended. Phase 2 requires its own backlog approval.
