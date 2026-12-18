# OpenLens Phase 4 results

Date: 2026-12-18

## Shipped

- P4-01–P4-07 are implemented under the approved decisions P4-D1–D7.
- `/pm/quality` reports Bug inflow/backlog, final-completion Bug resolution, lead/cycle percentiles, workflow-return rework, first-pass decisions, 14-day reopen cohorts, and explicit unavailable defect cards.
- Dummy mode was exercised before closeout trimming. Its quality stream closed with a final frame, and the page now labels dummy/history-unavailable history-derived metrics instead of presenting them as observed quality.

## Live read-only smoke (PoPlay-CMS 2145)

The live fixture returned 242 Task/Bug packages with 242/242 histories loaded. Bug inflow was 0, 56, 25, and 7 for the four weekly buckets; current unfinished Bug backlog was 27 (Low 17, Medium 6, High 4). Resolved Bugs: 35; lead P50/P85 12.8/12.9 days (n=35); cycle P50/P85 6.3/10 days (n=26, 9 excluded). Rework cohort 91, returned items 6, rate 6.59%, return events 6; first-pass Task 31/32 pass and 1 return, Bug 32/37 pass and 5 returns, with 20 immature Bugs; reopen mature 115, reopened 4, rate 3.48%, immature 65. Flow parity checks reported Bug inflow parity, weekly outflow=PM throughput, and Burnup CFD-Done mismatches 0.

Raw quality SSE authentication was rechecked with the app's `op_instance_url`, `op_api_token`, and `op_use_dummy=0` cookies; `/api/settings` confirmed `useDummyData:false`. The first authenticated GET returned an upstream 502; after the required wait, the retry returned HTTP 200, `done:true`, 247 frames, and a non-zero final report in 94,456 ms. Final counts matched the domain smoke: Bug inflow 88, resolved Bugs 35, rework cohort 91 with 6 distinct returned items, first-pass decided n 32/37/69 (Task/Bug/Total), and reopen mature cohort 115.

## Verification and limits

- Every `scripts/check-*.ts` ran once in the default timezone and once with `TZ=UTC`; every script exited 0, including `check-history-performance.ts`.
- `npx tsc --noEmit` and `pnpm build` exited 0. `pnpm lint` reported only the three approved `.gitnexus/run.cjs` `no-require-imports` errors.
- GitNexus analyze succeeded on the one permitted retry after the FTS inconsistency; detect-changes exited 0 with medium risk, 6 files, 21 symbols, and 2 affected processes (`partial:false`, `truncated:false`).
- HTTP route checks returned 200 for `/pm`, `/pm/daily`, `/pm/flow`, `/pm/quality`, `/workload`, and `/dashboard`; this is not visual/browser verification.
- User Story quality metrics are not covered. Defect attribution is blocked by missing Bug-origin links, Environment values, and rework-hour classification. Dummy data has no status history.
- The closeout did not independently QC-verify the work. Dev self-verified, not independently QC-verified.
