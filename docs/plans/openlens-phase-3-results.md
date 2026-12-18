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

The requested PoPlay-CMS project 2145 live smoke could not obtain numbers: both the initial run and the mandated retry returned `502 Bad Gateway` while fetching the OpenProject project collection. Consequently live reconciliations (remaining/type buckets, WIP, aging/overdue, priority, unassigned, estimate coverage, capacity, Burnup=CFD Done, and weekly outflow=throughput) remain unverified and no live values are recorded as facts.

live reconciliation pending: upstream OpenProject 502. Read-only project-2145 readiness attempts were recorded at 2026-12-18T16:21:11.3748170+07:00 (502), 16:26:11.6796076+07:00 (502), 16:31:11.9266216+07:00 (502), and the owner-requested final attempt at 16:33:15.8652946+07:00 (502). No further retries were made after the final attempt.

The dummy-mode workload report/domain checks passed, including all-type remaining, aging/overdue, priority, unassigned and estimate fixtures. With `USE_DUMMY_DATA=true`, a fresh production server returned HTTP 200 for `/pm`, `/pm/daily`, `/pm/flow`, `/workload` and `/dashboard`; the workload SSE returned HTTP 200, emitted its stream and closed in 13.3 seconds. This was an HTTP smoke only, not a visual/browser verification.

## Regression evidence

- Every `scripts/check-*.ts` was run individually under the default timezone and `TZ=UTC`.
- All local/domain checks passed in both timezone runs.
- `check-live-phase0.ts` and `check-history-performance.ts` failed in both runs and on the retry with the same upstream 502; no assertion was weakened.
- `npx tsc --noEmit` passed.
- `pnpm build` passed and included `/api/openproject/workload-report-stream`.
- `pnpm lint` reported only the three approved `.gitnexus/run.cjs` errors.
- GitNexus was current before verification; the closeout index/detect-changes evidence is recorded by the dispatch report.

## Known limits

- UI was not browser/visually verified.
- Live OpenProject numbers and reconciliation claims are unavailable while project 2145 returns 502.
- Estimate coverage is 0% in the approved live baseline, so remaining effort is unavailable there.
- No capacity source is approved, so capacity load is unavailable.
- Cold workload loading remains materially slower than warm page HTML; the dummy SSE cold request took about 13.3 seconds.
- Dummy data has no historical status evidence; history-dependent values must remain unavailable rather than fabricated.
