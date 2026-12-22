# OpenLens Phase 3 results

Date: 2026-12-18  
Verification: Dev self-verified, not independently QC-verified.

## Delivered

- P3-01: `/workload` now shows all-type remaining alongside the legacy Task/Bug development workload, with Other and unmapped-status buckets.
- P3-02: WIP per member is shown with Unassigned, start-not-observed and User Story-not-covered counts.
- P3-03: Aging buckets and development overdue are shown per member with an as-of timestamp.
- P3-04: Priority load is shown by priority, type and deadline bucket.
- P3-05: Unassigned work is split into Committed, Planned backlog and Other.
- P3-06: Estimate coverage and remaining effort use the documented leaf-item and estimate-minus-spent proxy rules.
- P3-07: Capacity is explicitly unavailable because no approved capacity source exists.
- The workload report is streamed from `/api/openproject/workload-report-stream`; dummy mode now labels history-dependent values as unavailable.

## Live and dummy evidence

The earlier PoPlay-CMS project 2145 smoke returned `502 Bad Gateway`; the dated live run below succeeded after the upstream recovered.

Live reconciliation completed on 2026-12-22: authenticated project 2145 returned 409 work packages and 242/242 history items covered (0 failed, 0 aborted). Fresh-server stream wall times were PM 122.9s, flow 17.2s, daily 28.5s, quality 27.2s and workload 38.5s; all five closed, and the workload final frame matched the domain counts (all-type remaining, WIP/member, aging/overdue, priority, unassigned and estimate coverage).

The workload stream hang was caused by timed-out history fetches being retried/treated as successful in shared concurrency handling; timed-out attempts are now terminal failures, and the workload route has a bounded history timeout that emits an error frame and closes.

The dummy-mode workload report/domain checks passed, including all-type remaining, aging/overdue, priority, unassigned and estimate fixtures. With `USE_DUMMY_DATA=true`, a fresh production server returned HTTP 200 for `/pm`, `/pm/daily`, `/pm/flow`, `/workload` and `/dashboard`; the workload SSE returned HTTP 200, emitted its stream and closed in 13.3 seconds. This was an HTTP smoke only, not a visual/browser verification.

## Regression evidence

- Every `scripts/check-*.ts` was run individually once; all exited 0.
- The focused workload/domain checks, tsc and production build passed.
- All `scripts/check-*.ts` checks exited 0, including the live checks.
- `npx tsc --noEmit` passed.
- `pnpm build` passed and included `/api/openproject/workload-report-stream`.

## Known limits

- UI was not browser/visually verified.
- Live values reflect the successful 2026-12-22 run; upstream availability may vary.
- Estimate coverage is 0% in the approved live baseline, so remaining effort is unavailable there.
- No capacity source is approved, so capacity load is unavailable.
- Cold workload loading remains materially slower than warm page HTML; the dummy SSE cold request took about 13.3 seconds.
- Dummy data has no historical status evidence; history-dependent values must remain unavailable rather than fabricated.
