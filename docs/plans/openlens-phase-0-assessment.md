# OpenLens Phase 0 Technical Assessment

**Date:** 2026-12-17
**Baseline:** commit `2d81666e821f45bd083671ef05f823fb41858519`
**Status:** Canonical Phase 0 assessment referenced by Knowns spec `specs/openlens-phase-0-foundation` (owner-approved 2026-12-17)
**Roadmap:** `docs/plans/OpenLens_Performance_Improvement_Plan.md`

## Owner decisions (2026-12-17, Minh Pham)

| # | Decision | Consequence |
|---|---|---|
| OD-1 | Findings are attached as notes to the existing P0-01..P0-08 tasks. No parallel backlog. | Findings attached as task notes on 2026-12-17; spec task links unchanged. |
| OD-2 | This document is the canonical `docs/plans/openlens-phase-0-assessment.md`. | Closes the missing-source gap in risk 1 below (P0-01). |
| OD-3 | `Confirmed` and `Closed` count as Completed. | `isWorkPackageCompleted` and every metric derived from it (Member Completed, throughput, cycle time, Burnup done) must be aligned with CFD/Team breakdown. Implementation via `OL-9QARP9` after GitNexus impact analysis and regression fixtures; not yet implemented. |
| OD-4 | Keep the legacy stuck-ticket rule (`countStuckTickets`) unchanged. | `OL-5K2FB8` stays deferred. Phase 0 adds a regression fixture that freezes the current behavior, so later aging/stuck work cannot change it silently. |

Where the sections below list these items as open questions, the owner decisions above take precedence.

**Scope:** Phase 0 of `docs/plans/OpenLens_Performance_Improvement_Plan.md` only. No Phase 1-6 design beyond noting where Phase 0 findings change them. The assessment was read-only: no code, git or OpenProject writes. Live OpenProject evidence came from read-only GET requests with a token kept outside the repository. Repo HEAD: `2d81666e821f45bd083671ef05f823fb41858519` (2026-12-17T13:12:39+07:00).

## 0. Critical framing finding (read this first)

Knowns shows that **a Phase 0 backlog has already been formally approved**: `specs/openlens-phase-0-foundation` (approved by Minh Pham 2026-12-17, "yes, i approve") with 8 linked tasks `OL-T2F4BV` (P0-01) … `OL-CJYH3C` (P0-08), locked decisions D1–D6, and explicit scenarios S1–S8. That spec and those tasks all cite **`docs/plans/openlens-phase-0-assessment.md`** (dated 2026-12-17, same baseline commit as above) as "the repository assessment [that] owns detailed findings."

**Until this document was written, that file did not exist in the repository.** `Glob docs/plans/*.md` returns only `fix-team-breakdown-counts.md`, `fix-open-workload-chart.md`, and `OpenLens_Performance_Improvement_Plan.md` (itself untracked). Two other plan docs referenced throughout Knowns task history — `docs/plans/cfd-stage-mapping.md` and `docs/plans/burnup-cfd-reconciliation.md` — are likewise absent. Task `OL-T2F4BV` (P0-01) is explicitly scoped to "reconcile missing plan/spec references and draft-decision drift," so this gap is already known to the project, not new — This document now fills that gap (OD-2). Its findings independently corroborate the approved backlog and flag every overlap or conflict. See AC6/AC8/AC9.

This also means AC8 ("propose a backlog") is partly moot: a backlog already exists, is already approved, and is more detailed in places (it has locked decisions and scenarios this plan document doesn't). It does not propose a competing backlog; instead it cross-checks its findings against the existing P0-01..P0-08 scope and flagged gaps/overlaps.

## AC1 — Baseline check results

| Check | Command | Result |
|---|---|---|
| Lint | `pnpm lint` (eslint) | **FAIL — 3 pre-existing errors**, all in the generated `.gitnexus/run.cjs` (`@typescript-eslint/no-require-imports` at lines 29–31). This is a generated file, not hand-written source; multiple Knowns task notes (OL-HWBMAB, OL-T2F4BV) already record this exact exception and ask for it to be "explicitly approved" rather than fixed. No other lint errors anywhere in `app/`, `core/`, `feature/`, `scripts/`. |
| Type check | `npx tsc --noEmit` | **PASS** — no output, exit clean. |
| Build | `pnpm build` (Next.js 16.2.11, Turbopack) | **PASS** — compiled in 10.5s, typechecked in 10.3s, 25 static pages + all API routes generated with no errors or warnings. |
| `scripts/check-member-breakdown.ts` | `npx tsx scripts/check-member-breakdown.ts` | **PASS** — 26/26 checks GREEN (type/status column reconciliation, overdue rule, completion-rate edge cases, drill-down ticket-list matching). |
| `scripts/check-workload.ts` | `npx tsx scripts/check-workload.ts` | **PASS** — 6/6 checks GREEN (Workload page and PM page open-development-workload parity, ticket-list matching, status-list-not-yet-loaded fallback). |
| `audit-burnup-cfd-live.mjs` | run read-only against PoPlay-CMS (project 2145), credentials loaded in-process from `op-readonly.env`, never printed | **RAN — see AC2 for output.** Not a pass/fail script; it is diagnostic. |
| GitNexus change detection | `detect_changes({scope: "all"})` | **Clean — 0 changed symbols, 0 affected processes, risk "none"**, confirming this session made no repository writes. |

**Baseline verdict:** existing checks are green except the one already-documented generated-file lint exception. This matches the exit-gate language in `specs/openlens-phase-0-foundation` ("lint passes or exact exception approved") — the exception is the same one already on record, not a new failure.

## AC2 — Live API evidence summary (PoPlay-CMS, project 2145, read-only GETs)

Credentials were loaded in-process from `op-readonly.env` by a short Node script and never echoed; only aggregate counts, ticket IDs, timestamps and status names below were observed/printed. Request volume: one paginated Task/Bug fetch (2 pages, 399 total work packages), 5 activity-history GETs, 1 single-work-package GET, 1 schema GET — modest, no bulk crawling, matching the envelope's instruction.

| Item | Evidence | Level |
|---|---|---|
| Task/Bug coverage | 233 of 399 work packages are Task/Bug. Status distribution: Developed 60, Done 73, Confirmed 35, Resolved 19, Cancelled 32, In Reviewed 3, Open 5, In Progress 2, Pending 4. | confirmed |
| User Story coverage | **Not sampled** — the audit script filters to Task/Bug only by design (matches the app's CFD scope). No User Story-specific sample was pulled this session. | gap — explicit |
| Reopen example | **Not found in the 5-ticket history sample.** None of the 5 sampled tickets showed a backward transition; a larger or targeted sample would be needed. | gap — explicit, not guessed |
| Cancellation example | 32 Cancelled Task/Bug exist in-project (aggregate count only); no individual cancellation activity history was pulled this session. | partial — population confirmed, event-level evidence not sampled |
| Reassignment example | **Not sampled.** Activities responses were only grepped for status-related `details`; assignee-change details were not inspected. | gap — explicit |
| Deadline (customField25) change example | **Not sampled** — no activity history was searched for a customField25 change event. | gap — explicit |
| History completeness / initial state | Confirmed present for all 5 sampled tickets: each history starts with "Status set to Open" (or equivalent) as the first activity, i.e., creation state is recorded, not inferred. Transition counts ranged 3–5 per ticket, activity counts 5–7 (comments/other fields included). | confirmed, small sample (n=5) |
| Activity timestamp semantics / timezone | `createdAt` on activities is an ISO-8601 UTC timestamp (`Z` suffix), consistent with `work_package.createdAt/updatedAt`. No per-user/instance timezone offset was observed in the payload; the app's own timezone handling is a UI/domain-layer concern, not something the API encodes. | confirmed (format), unknown (instance-configured display timezone — not asked of the API) |
| Locale of status names | English only in this sample ("Open", "In Progress", "Developed", "Done", "Confirmed", "Resolved", "In Reviewed", "Cancelled", "Pending"). Activity `details[].raw` text ("Status set to X", "Status changed from X to Y") is also English and matches exactly the regexes `parseStatusTransitions` expects. No non-English locale was observed or tested. | confirmed for this instance/session; not proof the instance can never be set to another locale |
| Pagination behaviour/limits | Offset-based (`offset=1,2,3…`, `pageSize=200`); 399 total fetched across 2 pages with no duplicates or gaps observed (count matches `page.total`). Matches the app's own `fetchWorkPackagesForProjectChunked` request shape (same filter, same pageSize convention per the script's comment). | confirmed |
| Permission gaps | **Not tested this session** — no deliberate 401/403 probe (e.g., against an inaccessible project) was made, to keep request volume minimal and avoid any accidental write/side-effect risk. | gap — explicit, not guessed |
| customField25 type and semantics | Confirmed via `/api/v3/work_packages/schemas/2145-1`: `customField25` = `{"type":"Date","name":"Release Dev","required":false,"writable":true}`. On the sampled ticket it was `null` (ticket had no deadline set at all — `dueDate` was also `null`), consistent with the plan's documented fallback chain (customField25 → dueDate → none). | confirmed |
| Identity / effort fields | Not specifically probed (no `estimatedTime`/`spentTime`/assignee-identity sampling this session); out of scope for this pass given the modest-request instruction and the Phase 0 plan's framing that capacity/effort work is phase 3+, deferred by D6 of the approved spec anyway. | not attempted |

**Headline new finding (fresh, 2026-12-17 live data, supersedes the 2026-12-10 notes in task 3kltwb):** `Confirmed` is a real, populated status on this instance (35 of 233 Task/Bug) and is **not** recognized by `isWorkPackageCompleted` (`core/domain/stats.ts:67-70`, which only matches `"done"`/`"developed"`). It **is** recognized by the CFD "Done" stage (`core/domain/cfd-stages.ts` lists `Confirmed` under `done`) and by the Team-breakdown status-group `done` bucket (`core/domain/status-groups.ts`, which derives from CFD stages). This is a real, live-confirmed three-way inconsistency between "Member Completed" (misses 35 tickets), CFD/Team-breakdown "Done" (includes them), already tracked as Knowns task `OL-9QARP9` — this session's evidence makes that task's population estimate current rather than an untested hypothesis.

## AC3 — Metric-definition validation table (plan §2.1 and §2.2 vs. code)

All rows read directly from `core/domain/{pm-stats,stats,status-groups,cfd-stages,workload,work-package-filters,flow}.ts`. "Match" means the code's current behavior matches the plan's stated "existing rule" column; it does not mean the behavior is correct or final — several rows below are already under active Knowns tasks changing them.

| # | Concept (plan §2.1/§2.2) | Plan's stated existing rule | Actual code (file:symbol) | Match? | Evidence |
|---|---|---|---|---|---|
| 1 | Release Dev Date | `customField25`, fallback `dueDate` when empty | `pm-stats.ts:effectiveDeadline` — `wp.customField25?.trim() \|\| wp.dueDate \|\| null`; same logic duplicated in `workload.ts` via `toMemberTicketRef` | **Match** | confirmed |
| 2 | Open tickets KPI | exact status `Open` | `pm-stats.ts:computeProjectOverview` — `(wp.statusLabel ?? wp.status) === "Open"` | **Match** (recently fixed by `OL-HWBMAB`, in-progress/committed) | confirmed |
| 3 | Member Completed | status `Done` or `Developed` | `stats.ts:isWorkPackageCompleted` — `statusLabel === "done"` or `"developed"` (lowercased) | **Match as documented** — but see AC2 headline finding: live data shows `Confirmed` (35 tickets, PoPlay-CMS) is excluded here while included in CFD/Team-breakdown "done". Plan itself calls this out as something to "audit how completion dates are derived." | confirmed (code) + confirmed (live population) |
| 4 | Overdue | open/pending/inProgress + deadline < today; QC+ excluded | `pm-stats.ts:isOverdue` → `canBeOverdue(group)` (status-groups.ts, true only for open/pending/inProgress) `&&` `getDeadlineUrgency(...) === "overdue"` (work-package-filters.ts, UTC whole-day comparison) | **Match** | confirmed |
| 5 | Completion rate | round(done/(total−cancelled)); no denominator → unavailable | `pm-stats.ts:computeProjectOverview` — `eligibleCount = totalCount - cancelledCount`; `completionRate: eligibleCount === 0 ? null : round(doneCount/eligibleCount*100)` | **Match**, including the null/"—" case (verified by check script) | confirmed |
| 6 | Open development workload | Task/Bug in open/pending/inProgress; excludes QC/done/cancelled | `workload.ts:isOpenDevelopmentWork` → `canBeOverdue(getStatusGroup(...))`; `computeOpenTaskBugWorkload` further filters to Task/Bug | **Match** (recently fixed by `qg86la`, in-review) | confirmed |
| 7 | Stuck | not Done/Cancelled/Closed, no update >2 days | `stats.ts:countStuckTickets` — `wp.statusLabel !== "Done" && !== "Cancelled" && !== "Closed"` (literal string equality, **not** lowercased/trimmed, unlike every other status comparison in the codebase) `&&` `updatedAt < now-2d` | **Partial match** — misses `Developed`, `Confirmed`, `Rejected` entirely (plan's own table even calls this "legacy… relabel as inactivity proxy"); and the case-sensitive comparison is an inconsistency against the rest of the domain layer (tracked by `OL-5K2FB8`, not yet started) | confirmed |
| 8 | Release Dev warning | within `NEXT_PUBLIC_RELEASE_DEV_WARNING_DAYS` (default 2) or past, not 100% done | `work-package-filters.ts:getReleaseDevUrgency` → `getDeadlineUrgency(customField25, percentDone>=100, RELEASE_DEV_WARNING_DAYS)` | **Match** | confirmed |
| 9 | Team breakdown | exclusive type/status buckets; Active = inProgress+review | `pm-stats.ts:toMemberTicketRef` + `computeMemberWorkload` — `STATUS_COLUMN_BY_GROUP` maps `inProgress`→`"active"` and `review`→`"active"`; type column is task/bug/other | **Match**, verified by 26 passing checks incl. "columns add up to total" | confirmed |
| 10 | Burnup/CFD | shared daily Task/Bug snapshots; Completed = Done band; cancelled excluded | `core/domain/flow.ts:computeFlowSnapshots` shared by `stats.ts:computeBurnup`/`computeCumulativeFlow`; cancelled/rejected excluded via `getCfdStage` returning `null` | **Match on shared computation** — **but see AC4**: the "using OpenProject status history when available" clause in the Project Overview doc is currently **never true in any live code path** (see AC4). All current Burnup/CFD output is reconstructed from *current* status + `closedAt ?? updatedAt`, with an "Unknown" band for ambiguous "done" timing. | confirmed |
| 11 | CFD stage table (§2.2) | Backlog/Pending/In Progress/QC/Done per the plan's status list | `cfd-stages.ts:CFD_STAGES` — statuses match plan's table exactly (Backlog: Open, New; Pending: Pending, On hold; In Progress: In Progress, Developing, Reopen; QC: Resolved, In Review, In Reviewed, Need to Review, Reviewed; Done: Developed, Done, Confirmed, Closed); Cancelled/Rejected excluded | **Match** | confirmed |
| 12 | All-type status groups (§2.2) | adds User Story statuses to open/review/done; unmapped → `isClosed` fallback (status groups), CFD → Backlog/Unknown fallback | `status-groups.ts:getStatusGroup` — derives from CFD stage first, then `USER_STORY_GROUP_BY_STATUS` (In Specification/Specified/Ready→open; Ready to Demo/Deployed Demo/Ready to SAT/Done SAT/Deploying/Ready to Live→review; Deployed Live→done), then falls back to `statuses?.find(...).isClosed ? "done" : "inProgress"` | **Match** — note the status-group fallback for an *unrecognized* status (not User-Story-listed, not CFD-mapped) is `isClosed`-based (`"done"` or `"inProgress"`), while `getCfdStage` itself has no `isClosed` fallback for CFD (unmapped Task/Bug statuses silently fall to **Backlog**, not Unknown — "Unknown" in `CFD_STAGES` is reserved for the live-history-missing case in `flow.ts`, not for unrecognized status names). This is exactly the documented difference the Project Overview calls out ("CFD also has an Unknown stage for missing history", separate from the "Unlisted statuses fall back to Backlog" rule) — not a bug, but worth stating precisely since the plan's prose could be read either way. | confirmed |

**Summary:** every row in plan §2.1/§2.2 that has a corresponding, already-shipped code path matches the plan's stated "existing rule" as written. The two places where behavior diverges from what a naive reading of the Project Overview promises — (a) Burnup/CFD "using status history when available" never actually has history available in any live caller, and (b) `isWorkPackageCompleted` excluding `Confirmed` while CFD/Team-breakdown include it — are **both already tracked** as open Knowns work (`3kltwb`/P0-06-07 and `OL-9QARP9` respectively), not newly discovered defects. This session adds fresh, dated live-data confirmation to both.

## AC4 — `core/openproject/status-history-cache.ts` assessment

**What it stores:** only a derived, minimal projection — a `Map<"instanceUrl#id", {updatedAt, transitions: StatusTransition[]}>` where `StatusTransition = {at, status}` (from `core/domain/types.ts`). It does **not** store full raw activity events (no actor, no activity ID, no before/after pair, no field-level diffs) — only the resulting status name and its effective timestamp. Cache invalidation is keyed on `updatedAt`: if a ticket's `updatedAt` no longer matches, `getCachedStatusHistory` returns `undefined` (a silent cache miss, not an explicit "stale" signal). There is an in-memory 20,000-entry LRU-ish eviction (`MAX_ENTRIES`, evicts oldest-inserted key — not oldest-accessed, so it's FIFO, not true LRU) but **no TTL and no process-restart persistence** (it's a module-level `Map`, gone on redeploy).

**Is it wired to anything right now?** **No.** Confirmed by two independent methods:
1. `impact({target: "getCachedStatusHistory", direction: "upstream"})` → `impactedCount: 0, risk: LOW, epistemic: "exact"` (and identical for `parseStatusTransitions`).
2. Repo-wide `grep -rn "getCachedStatusHistory|parseStatusTransitions|cacheStatusHistory"` across `*.ts` finds only the three functions' own definitions — zero call sites anywhere in `app/`, `core/`, `feature/`, or `scripts/`.

This matches Knowns task `3kltwb`'s own notes exactly ("Added activity-detail parser and bounded server cache primitives... Remaining required plan work: fetch activity histories with bounded concurrency/cache through client facade"): the cache and parser are **scaffolding already built for the in-progress history-integration work**, not dead/orphaned code in the sense of "should be deleted" — but today, this session's evidence confirms, they contribute nothing to any user-facing computation. `computeProjectManagerReport` (`core/domain/pm-report.ts:23-28`) has `history: StatusHistoryById = new Map()` as its only default, and **every one of its three call sites** (`app/api/openproject/pm-report/route.ts:32`, `app/api/openproject/pm-report-stream/route.ts:53`, `scripts/check-workload.ts:92`) calls it with exactly 4 arguments, never passing a 5th `history` argument. Dashboard's direct calls (`feature/dashboard/dashboard-page.tsx:95-96` → `computeBurnup`/`computeCumulativeFlow`) likewise never pass `history`. **Every Burnup/CFD computation in the running app today uses the empty-history fallback path** in `flow.ts:flowStageOn` (current status + `closedAt ?? updatedAt` heuristic, flagged "Unknown" when a "done" ticket's completion timing can't be placed relative to the sampled day).

**Can it be extended for normalized events?** The shape (`{at, status}`) is a strict subset of the plan's proposed `NormalizedEvent` (§6 of the plan) — it has `occurredAt`/`after` equivalents but no `activityId`, `sequence`, `before`, `actorId`, `assigneeAtEvent`, or `confidence`. `parseStatusTransitions` already demonstrates the hard part (parsing OpenProject's Formattable `details[].raw` text, e.g. "Status set to Open" / "Status changed from X to Y" — confirmed live, section AC2) but discards everything except the resulting status and timestamp; it would need to retain activity ID/version for the plan's required "deterministic ordering/dedup" (and per task `OL-D8SGHN`/P0-05, that is exactly the next planned increment). **Extending in place, rather than building a second history system, is the only sound option** — a second mechanism would directly contradict the plan's "reuse `core/openproject/status-history-cache.ts`... extend rather than duplicate" instruction, and would conflict with the already-approved D4 ("Reuse task 3kltwb for P0-06/P0-07; j9usgn remains on hold, not a second history implementation").

## AC5 — Reusable components / domain functions for later phases

| Function / component | File | Reusable for |
|---|---|---|
| `getStatusGroup`, `canBeOverdue` | `core/domain/status-groups.ts` | Any later-phase metric needing the shared open/pending/inProgress/review/done/cancelled bucketing (Phase 1 "remaining mapped work", Phase 3 workload/capacity) |
| `getCfdStage`, `CFD_STAGES` | `core/domain/cfd-stages.ts` | Phase 2 flow/aging work — single source of truth for Task/Bug workflow stage |
| `toMemberTicketRef` | `core/domain/pm-stats.ts` | Already the shared "ticket → drill-down row" mapper used by both Team-breakdown and Workload click-throughs; Phase 1 daily-monitor exception lists should reuse this rather than re-deriving columns |
| `effectiveDeadline` (currently private to `pm-stats.ts`) | `core/domain/pm-stats.ts` | Logic is duplicated conceptually in `workload.ts`/`work-package-filters.ts`'s `getReleaseDevUrgency`; worth exporting/sharing before Phase 1 adds more deadline-dependent views (noted as a risk in AC6) |
| `getDeadlineUrgency` | `core/domain/work-package-filters.ts` | Generic single-date urgency check already used for overdue/warning; reusable as-is for Phase 1 "Due today/tomorrow" and "Newly overdue" |
| `computeFlowSnapshots`, `statusAt`, `flowStageOn` | `core/domain/flow.ts` | The shared daily-snapshot engine behind Burnup/CFD; Phase 2's WIP/stage-age/cycle-time work should extend this rather than re-walk work packages per metric |
| `status-history-cache.ts` + `parseStatusTransitions` | `core/openproject/status-history-cache.ts`, `core/openproject/openproject-api.ts` | Scaffolding for Phase 0's own P0-05/P0-06 history-normalization work (see AC4) — not yet reusable by anything downstream until wired |
| `fetchAllPages` / `createSseResponse` / `useSseStream` | `core/streaming/*` | Already generic (documented in `docs/progressive-paginated-stream.md`); Phase 1 Daily Monitor and Phase 2 Flow Analytics can reuse this directly per the plan's own instruction ("reuse Manager project picker and SSE infrastructure") |
| `MemberTicketsDialog` + `workloadSegmentSelection` helper | `feature/pm/components/member-tickets-dialog.tsx` | Generic ticket-list drill-down dialog already wired to both Team-breakdown and Workload charts; reusable for every later-phase "click a number, see the tickets" requirement in the plan's §3 "Drill-down" contract |
| `scripts/check-member-breakdown.ts`, `scripts/check-workload.ts` | `scripts/` | Existing pattern for domain-logic regression checks (no test framework yet, per Project Overview §11) — Phase 0's "regression fixtures before adding pages" instruction should follow this exact pattern, not introduce a new one without approval |

## AC6 — Risks / missing data / conflicts

| # | Risk / gap | Severity | Blocks Phase 0 exit? | Evidence |
|---|---|---|---|---|
| 1 | **Duplicate/unknown-relationship Phase 0 work**: this BA dispatch and the already-approved `specs/openlens-phase-0-foundation` backlog (8 tasks) cover overlapping ground, and the backlog's cited source-of-truth document (`docs/plans/openlens-phase-0-assessment.md`) does not exist in the repo. | **High** | Yes — P0-01 (`OL-T2F4BV`) is explicitly about reconciling this, and is not done | confirmed |
| 2 | Burnup/CFD "status history when available" is **never** available in any live path today (AC4) — the Project Overview doc's wording ("using OpenProject status history when available") is accurate only in the narrowest technical sense (the parameter exists) and could mislead a reader of that doc alone. | Medium | No — already owned by `3kltwb`/P0-06/P0-07, in progress | confirmed |
| 3 | `isWorkPackageCompleted` excludes `Confirmed` (35/233 live Task/Bug on the sampled project) while CFD and Team-breakdown include it as "done" — a real, currently-live three-way metric disagreement a manager could notice today. | High (for user-facing trust in numbers) | No — already owned by `OL-9QARP9`, but **not yet scheduled/started**, and this session's live numbers make it concrete rather than theoretical | confirmed |
| 4 | `countStuckTickets`'s case-sensitive literal exclusion list (misses `Developed`, `Confirmed`, `Rejected`; breaks if a status label's case ever differs) is inconsistent with the rest of the domain layer's case-insensitive handling. | Low–Medium | No — tracked by `OL-5K2FB8`, not started | confirmed |
| 5 | Phase 0 live-sampling coverage this session is **Task/Bug only** — no User Story sample, no reopen/reassignment/customField25-change activity example, no permission-denied probe. The plan's own Phase 0 step 3 explicitly asks for all of these. | Medium | Partially — `OL-6E8NSH` (P0-02) is the canonical owner of this and is **not yet done**; this session's evidence is a useful but incomplete down payment on it | confirmed (gap, stated not guessed) |
| 6 | GitNexus symbol-count discrepancy: CLAUDE.md's embedded index stats (1833 symbols / 4176 relationships / 154 processes) do not match the live `gitnexus://repo/open-lens/context` resource (1602 symbols / 169 files / 130 processes) read this session. Both could be correct at different points in time, but the dispatch envelope's claim of "freshly re-indexed at HEAD" was not independently verifiable beyond HEAD-SHA matching. | Low–Medium (affects how much weight `UNKNOWN`/zero-caller results should carry) | No, but should be resolved before relying on GitNexus counts as a freshness proof elsewhere | confirmed as a discrepancy; root cause unknown |
| 7 | `op-readonly.env` is untracked and **not** gitignored (confirmed via `git status --porcelain`). It was not touched, staged, or committed in this session, but it is sitting in the working tree unprotected. | Medium (secret hygiene, not a Phase-0 code risk) | No, but worth a human follow-up outside this dispatch's scope | confirmed |
| 8 | `docs/plans/OpenLens_Performance_Improvement_Plan.md` itself is untracked (not yet committed) even though it is the subject of this whole assessment and of an already-approved spec that treats it as a source. | Low | No | confirmed |
| 9 | Release Dev Date's exact operational meaning (Q7, "deployed to Dev" vs. "dev complete") is still unresolved per a 7-day-old project memory; not re-settled this session. Several Phase 1/5 on-time-delivery metrics in the plan depend on this. | Medium | Yes, for P0-03/`OL-F86HS2`'s "approve reporting contract" AC | hypothesis (stale memory, flagged as such) |

## AC7 — Required adjustments to the plan

1. **Add an explicit reconciliation step before any further Phase 0 work**, pointing at Knowns task `OL-T2F4BV` (P0-01). **Reason:** the plan's Phase 0 §4 step 1 asks to "review existing plans," but a plan already exists in Knowns (not in this document) that the agent executing this plan would not otherwise discover. **Evidence:** `specs/openlens-phase-0-foundation` + 8 linked tasks, confirmed via Knowns `tasks.list`/`decision.list`.
2. **Correct the Project Overview's Burnup/CFD description** ("using OpenProject status history when available," `docs/PROJECT_OVERVIEW.md` §5.4/§9) to state plainly that, as of this baseline, history is never available in any live path — or defer the correction until `3kltwb` wires it, whichever the owner prefers, but do not leave the current wording as an implicit claim of a capability that doesn't exist yet. **Reason:** matches the plan's own "preserve existing… definitions" instruction only if the documentation is honest about current behavior; the plan's Phase 0 step 4 already asks to "inspect whether it stores full events or only derived status history" — this assessment supplies that answer (AC4) and it should be reflected back into the docs the plan references. **Evidence:** AC4.
3. **Elevate `OL-9QARP9` (Confirmed/Closed completion semantics) to a Phase 0 blocking item**, not a loose follow-up, because P0-03/`OL-F86HS2`'s acceptance criterion requires "owner explicitly approves… milestone/type/status IDs" before any Phase 1+ metric work proceeds, and this session's live data makes the disagreement concrete rather than theoretical. **Reason/Evidence:** AC2, AC3 row 3, AC6 item 3.
4. **Scope Phase 0 step 3's live sampling explicitly against the already-approved P0-02 (`OL-6E8NSH`) acceptance criteria**, since this document's own Phase 0 §4 step 3 largely restates what P0-02 already specifies in more detail (sanitized evidence across Task/Bug/User Story, reopen, cancellation, reassignment, deadline change). **Reason:** avoids two different "what counts as done" bars for the same sampling work. **Evidence:** `specs/openlens-phase-0-foundation` AC-2 text vs. plan §4 step 3 text, read side-by-side this session.
5. **Add `countStuckTickets`'s case-sensitivity bug to the Phase 0 regression-fixture set** (plan §4 step 5, "add regression fixtures before adding pages") rather than leaving it solely as the separate follow-up `OL-5K2FB8`, since any new "aging"/"stuck" work in Phase 1/2 will inherit this inconsistency if it isn't fixed or explicitly fenced off first. **Reason/Evidence:** AC3 row 7, AC6 item 4.

## AC8 — Proposed Phase 0 implementation backlog

**Framing note (repeating AC0):** an approved backlog already exists (P0-01 through P0-08, `specs/openlens-phase-0-foundation`). The items below are **not a second backlog** — they are this session's findings mapped onto that existing backlog's items, plus two items the existing backlog does not explicitly cover. Do not create new Knowns tasks from this list without Lead/owner reconciling it against the existing one first (this is itself AC7 item 1 / open question 1).

| # | Title | Maps to existing task | Description | Acceptance criteria (additional, beyond the existing task's own ACs) | Dependencies | Size | Needs stakeholder decision? |
|---|---|---|---|---|---|---|---|
| 1 | Reconcile this BA report with `docs/plans/openlens-phase-0-assessment.md` | `OL-T2F4BV` (P0-01) | Decide whether to author the missing assessment doc from this report, merge the two, or retire one | A single, discoverable Phase 0 assessment document exists and is referenced consistently by Knowns and by the repo | None | S | **Yes** — which document becomes canonical |
| 2 | Extend live-sampling coverage to User Story + reopen/reassignment/deadline-change activity examples | `OL-6E8NSH` (P0-02) | This session covered Task/Bug status-history only; P0-02's AC explicitly requires User Story and the other event kinds | Sanitized evidence exists for each named category, or its absence on this instance is explicitly recorded | This report (as partial input) | M | No (read-only) |
| 3 | Resolve Confirmed/Closed completion-semantics conflict | `OL-9QARP9` + `OL-F86HS2` (P0-03) | Decide whether `isWorkPackageCompleted` should include Confirmed/Closed, and whether that changes CFD/Team-breakdown instead | Decision recorded with a Knowns Decision draft; GitNexus impact re-run before any code change (task already flags "critical impact") | AC2 live evidence (this report) | M | **Yes** |
| 4 | Fix or fence `countStuckTickets` case-sensitivity and missing statuses | `OL-5K2FB8` | Align stuck-ticket exclusion with the case-insensitive status-group logic used everywhere else, or explicitly document why it stays legacy | Regression fixture added; existing "Stuck tickets" dashboard number does not silently change without approval | None | S | **Yes** — behavior change needs product sign-off per plan's "Preserve existing business definitions" rule |
| 5 | Resolve GitNexus symbol-count discrepancy | none (new) | Determine why CLAUDE.md's embedded stats (1833/4176/154) differ from the live context resource (1602/169/130) before further dispatches cite either as proof of freshness | A single trusted freshness signal (e.g., commit SHA + timestamp) is agreed and documented | None | S | No (tooling hygiene) |
| 6 | Secure `op-readonly.env` | none (new) | Untracked, ungitignored credential file sitting in the working tree | File is gitignored and/or moved outside the repo; confirm no accidental `git add -A` has ever staged it (history check) | None | S | No, but needs a human with repo-history access |

**Phase 0 exit-gate items that cannot be met without stakeholders** (cross-referencing the plan's own exit gate and `specs/openlens-phase-0-foundation`'s AC-3/D6): approval of the Confirmed/Closed completion semantics (item 3 above); resolution of Release Dev Date's operational meaning (Q7); approval of workflow/milestone mappings beyond what's already locked in D1-D6; any capacity/attribution/custom-field decisions (explicitly deferred by D6, not attempted this session).

## AC9 — Open questions for the user/stakeholders

1. Reconcile this report against the already-approved Phase 0 backlog (`specs/openlens-phase-0-foundation`) and its missing source document `docs/plans/openlens-phase-0-assessment.md` — which becomes canonical, or do they merge?
2. What does Release Dev Date mean operationally: deployed-to-Dev-environment, or dev-complete (prior open question Q7)?
3. Should `Confirmed` (and `Closed`) count as "completed" for Member Completed/throughput/cycle-time purposes, matching CFD/Team-breakdown — given 35 of 233 live Task/Bug on the sampled project are `Confirmed` today?
4. Should `countStuckTickets` be changed to case-insensitive matching and extended to recognize `Developed`/`Rejected`, or is the current legacy behavior intentionally frozen until a later phase relabels "Stuck" entirely (as the plan itself suggests)?
5. Is the existing Phase 0 live-sampling task (`OL-6E8NSH`) still the sole owner of further live evidence collection, or should this session's partial Task/Bug-only sample be treated as sufficient input toward closing it?

---

## Resolution notes (2026-12-17)

- Risk 6 (GitNexus count discrepancy) is resolved. The counts embedded in CLAUDE.md predate the re-index; a full re-index at HEAD on 2026-12-17 produced 1,602 nodes / 3,881 edges / 130 flows. Large spec files (`spec.json.json`, `spec2.yml`) are skipped by the indexer (>512 KB).
- Risk 7 (`op-readonly.env`) is resolved. The credential file was moved outside the repository.
- D5 ("No Orca") was waived by the owner for Phase 0 on 2026-12-17.
- The 3 lint errors in the generated `.gitnexus/run.cjs` are an approved known exception (owner, 2026-12-17).
- `docs/plans/cfd-stage-mapping.md` and `docs/plans/burnup-cfd-reconciliation.md` are recorded as **unresolved, not recreated** (owner, 2026-12-17). Their content is not reconstructed from memory.
- P0-01 (`OL-T2F4BV`) closed on 2026-12-17.

## AC2 addendum — live audit pass 2 (2026-12-17, P0-02)

Read-only, 30 GET requests on PoPlay-CMS (2145). Sanitized: no names or comment bodies. Full evidence is in the notes on Knowns task `OL-6E8NSH`.

| Area | Finding | Level |
|---|---|---|
| User Story type | Named `User story` (lowercase s, type id 6); 162 of 399 WPs. Sample n=50 shows only Open/Developed/Done/Cancelled; none of the specialized User Story statuses | confirmed (sample) |
| Cancellation | `Status changed from Open to Cancelled`, usually with `% Complete set to 100%` | confirmed |
| Reassignment | `Assignee set to` / `Assignee deleted (...)` pair; no single A→B line observed | likely |
| Reopen | Status `Reopen` (id 11) exists, 0 current holders; historical use untested | unknown |
| QC entry, deadline change, comment-only | Not sampled. A `customField25` exists filter (`*`) returns HTTP 400 | unknown |
| Activity ordering | `id` is unique and monotonic instance-wide; `version` is per-WP, gap-free | confirmed (7 WPs) |
| System activities | `Dates changed by changes to related #N` exists; not every activity is a direct edit | confirmed |
| 404 semantics | Can't distinguish deleted from not visible | confirmed (API design) |
| Schemas | `customField25` "Release Dev" (Date) on Task, Bug and User story; other date CFs 20/22/27/30 | confirmed |
| Identity | Users referenced by `/api/v3/users/{id}`, distinguishable by ID | confirmed |
| Effort | estimated/remaining null 10/10; spentTime `PT0S` 10/10, so effort data is effectively unused | confirmed (sample) |
| Locale | English only (199 strings) | confirmed (sample) |

## AC2 addendum — live audit pass 3 (2026-12-17, P0-02, full Task/Bug population)

Read-only, 250 GET requests: all 238 Task/Bug activity histories plus 8 User story. Sanitized; full detail is in the notes on Knowns task `OL-6E8NSH`.

| Area | Finding | Level |
|---|---|---|
| Task QC path | Task never uses `Resolved`; QC is `In Reviewed`, seen in only ~25 of ~146 sequences. Most Tasks go In Progress → Developed/Done directly | confirmed (n=150) |
| Bug QC path | QC entry = `Resolved`; outcome = `Confirmed` (approved) or `Reopen` (rejected); 22 Bugs go Open → Cancelled | confirmed (n=88) |
| User story QC | Superseded by pass 4: US do enter CFD qc statuses (14/162) | superseded |
| Rework | `Reopen` used on 4 Bugs only. 18 backward stage moves on 14 WPs, of which 13 use ordinary statuses (e.g. Developed → In Reviewed, In Progress → Open) | confirmed |
| Deadline population | customField25 set on 9–12% of each type; dueDate on 63% (Task), 97% (Bug), 81% (US). The dueDate fallback is the dominant path | confirmed (n=404) |
| Deadline change text | `Release Dev set to / changed from … to …`; dueDate appears as `Finish date`; dates as `DD Mon YYYY` | confirmed |
| Comment-only activities | 148 of 2,321 (6.4%) | confirmed (fetched subset) |
| Activity pagination | 1–46 per WP, no pagination or truncation observed | confirmed at this scale |
| Visibility | App filter total matches by construction only; no independent permission probe | unknown |

Implications: P0-03 milestones need an explicit "never entered QC" path, and QC differs by type (Task: In Reviewed; Bug: Resolved → Confirmed/Reopen). Rework detection can't rely on the `Reopen` name alone.

## AC2 addendum — live audit pass 4 (2026-12-17, P0-02, full User story population)

Read-only, 167 GET requests: all 162 User story histories, no errors. Sanitized; full detail is in the notes on Knowns task `OL-6E8NSH`.

| Area | Finding | Level |
|---|---|---|
| Specialized US statuses | None of the 10 `USER_STORY_GROUP_BY_STATUS` statuses occur (0/162, current or historical) | confirmed |
| **Unmapped status `Testing`** | Status id 9, isClosed false, 4 live US. Not in CFD_STAGES or the US mapping; `getStatusGroup` → inProgress via the fallback, `getCfdStage` → undefined | confirmed — needs a P0-03 decision |
| US QC | 14/162 enter CFD qc statuses (In Reviewed / Reviewed / Need to Review). Corrects the pass-3 hypothesis | confirmed |
| US rework | 13 backward moves on 12 US; `Reopen` used once | confirmed |
| Reassignment | `Assignee changed from X to Y` on 49/162 US (93 lines), plus `set to` (117) and `deleted` (3). Corrects pass 2 | confirmed |
| Deadline changes | 262 Release Dev + Finish date lines combined (split not tallied) | confirmed (combined) |
| Comment-only | 11 / 1,732 (0.6%) | confirmed |
| Activity volume | 1–52 per US, no truncation | confirmed |

**P0-02 closed on 2026-12-17.** Full histories cover 400 of 404 WPs (all Task/Bug/User story). The independent permission probe was deferred by the owner to P0-03/D6.

## P0-08 results (2026-12-17, Dev self-verified, no QC by owner override)

- **Done:** P0-01..P0-07, OL-9QARP9 (Confirmed/Closed = Completed), OL-0KFNFR (Testing → QC). All changes are uncommitted on `main`.
- **Live check, PoPlay-CMS 2145 (read-only GET, in memory, last 90 days):** history was fetched for all 238 Task/Bug work packages. Results:
  - None of the history requests was denied, failed, aborted or skipped.
  - 0 days where Burnup completed ≠ CFD Done; 0 days where the total ≠ the sum of bands.
  - Unknown band size is 0 at its maximum and on the last day.
  - 291 work packages count as completed under the OD-3 rule.
- **Permission probe:**
  - The project work-package list, statuses and memberships return 200.
  - A work package the token can't see returns 404, treated as "not visible".
  - The principals/users list returns **403** for the read-only token, so names must come from the links embedded in each work package.
- **Regression:** all 9 check scripts, `tsc` and `build` pass. Lint has only the approved `.gitnexus/run.cjs` exception. GitNexus was re-indexed; `detect-changes` is complete and reports CRITICAL across the Phase 0 surface (26 processes).
- **Open / not verified:**
  - Test IDs T09–T12 and T20 are not covered at Phase 0 level; T27 does not apply.
  - Not verified: the browser UI, live switching between users or instances, and the exact ticket lists behind drill-downs.
  - UI coverage indicator and Dashboard "estimated" label (3kltwb AC3) are deferred to Phase 1.
  - Completion is still dated by `closedAt ?? updatedAt`.
  - Day boundaries are still UTC; the Asia/Ho_Chi_Minh change is not implemented.
  - Neither `getReleaseDevUrgency` (no dueDate fallback) nor `getDeadlineUrgency` (mixes UTC and local time) has been fixed.

**Phase 0 closed 2026-12-17 by the owner (Minh Pham), with the open items above accepted as exceptions. Phase 1 requires separate approval.**
