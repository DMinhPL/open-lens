# OpenLens Phase 2 results

Date: 2026-12-18. Project: OpenProject 2145 (PoPlay-CMS).

## Delivery

- P2-01: Dashboard’s former creation-to-completion chart is labelled Lead time and a separate first-In-Progress-to-completion Cycle time is available.
- P2-02/P2-03: `/pm/flow` reports Task/Bug WIP, stage/member breakdown, stage age and work-item age. Aging defaults are 7 days (warning) and 14 days (critical).
- P2-04: Time in status reports median/P85 residence per stage and type, summing repeat visits.
- P2-05: Cycle-time distribution reports sample size, percentiles and exclusions; missing history is not fabricated.
- P2-06/P2-07: Weekly inflow, outflow, reopened and cancelled counts are shown, with net backlog movement and a reconciliation warning.
- P2-08: Pending duration is reported as “Time in Pending — not a blocker signal”.
- Dummy mode keeps history-dependent values unavailable and labelled rather than inventing history.

## Live smoke (2145)

The 90-day report ran 2026-09-20 through 2026-12-18 with 242/242 Task/Bug histories loaded, 0 denied/failed/empty. Current WIP was 28 (QC 21, In Progress 2, Pending 2), with 3 start-not-observed items; 25 aging rows reconciled with WIP. Lead time n=177, p50=1.2 days; Cycle time n=125, p50=1 day, with 52 excluded. Four Pending tickets were present. Burnup completed equalled CFD Done on all 90 days, and weekly flow outflow equalled PM throughput for every bucket. Cold history load was 242 requests / 31.8 seconds; warm load was 0 requests / 1 ms.

## P2-07 reconciliation diagnosis

The four warnings are data-reality warnings, not a defect in the snapshot calculation. The same work package can legitimately be both created/inflow and reopened in one bucket, so adding distinct inflow and reopened event categories double-counts its expected movement while the CFD snapshot counts its net unfinished presence once. The warning is therefore useful disclosure; no behaviour change was made.

Mismatched buckets and the work packages responsible for the overlap were:

| Bucket | Difference | Work packages | Cause |
|---|---:|---|---|
| 2026-11-22 | -3 | 109021, 109022, 109048 | Created with a completed history, then moved through a non-completed state in the same reporting period; inflow/reopen overlap (109048 also completed again). |
| 2026-11-29 | -1 | 109518 | Created and completed before the later move to Pending; creation event and current snapshot span different workflow states. |
| 2026-12-06 | -3 | 110198, 109787 | 110198 was created/completed and later reopened; 109787 was created, completed, then returned to QC. Inflow/reopen or completion/reopen timing overlaps the weekly snapshot. |
| 2026-12-13 (partial) | -2 | 110783 | Created, completed, then reopened to In Progress during the partial bucket; inflow and reopen are not independent net additions. |

All statuses were mapped or explicitly excluded, histories were loaded, and no unknown-band or permission gap explained these four cases. This is data reality plus an intentionally conservative reconciliation warning, not a P2-07 defect.

## Regression evidence

Every `scripts/check-*.ts` passed in default TZ and `TZ=UTC`, except the earlier wrapper run that timed out the two live/performance checks; both were subsequently run without the wrapper timeout and passed: `check-live-phase0.ts` exit 0 in 46.1 seconds and `check-history-performance.ts` exit 0 in 48.0 seconds. `npx tsc --noEmit` passed, `pnpm build` passed, and `pnpm lint` reported only the three approved `.gitnexus/run.cjs` errors. GitNexus was freshly indexed successfully (2,096 nodes, 171 flows); fresh `detect-changes --scope all` reports 23 files, 109 symbols, 77 affected processes, critical risk, and no partial/truncated flag. The earlier 23-file/low-risk/0-process report came from the stale/incomplete index after the transient FTS failure; the file count remained the same because the worktree diff was unchanged, while the refreshed graph resolved more symbols/processes and raised the risk.

HTTP smoke against the current build on a separately started port 3100 returned 200 for `/pm`, `/pm/daily`, `/pm/flow` and `/dashboard`; that server was stopped, while the pre-existing port-3000 process was left untouched. This was not browser/visual verification. Cold-load latency remains a known limit. WIP limits are deferred, User Stories are not covered by flow metrics, and history-dependent dummy values remain unavailable.

Dev self-verified, not independently QC-verified.
