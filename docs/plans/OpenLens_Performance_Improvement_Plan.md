# OpenLens — Team Performance & Daily Operations Improvement Plan

**Status:** Proposed implementation plan (requires approval and codebase verification)  
**Date:** 2026-12-11  
**Audience:** Product owner, project manager, engineering team and coding agents  
**Suggested repository location:** `docs/plans/openlens-performance-improvement.md`

## 1. Objective and scope

Extend the existing OpenLens Manager workspace into a reliable daily management and team delivery analytics tool. The manager should be able to answer: What changed today? What is progressing? What is waiting or blocked? Which member needs support? How reliable is delivery? What proportion of work requires correction, and why?

Preserve OpenProject as the system of record, the existing Member/Manager modes, read-oriented architecture, project filters, progressive loading, drill-down behavior and current domain definitions. Do not replace working charts or introduce a second ticket tracker. Deliver incremental, independently testable changes. Do not introduce employee rankings or a composite performance score.

### Success criteria

- A manager can prepare for a daily standup from one exception-oriented view and open the exact tickets behind every count.
- Development progress, QC/acceptance progress and final delivery are distinguishable.
- Bottleneck indicators identify both the affected stage and the actual aging tickets.
- Workload is separated from capacity; overload is reported only with adequate effort and availability evidence.
- Quality rates have explicit populations, denominators, observation periods, attribution rules and coverage.
- All new metrics reconcile with the relevant ticket lists and shared status definitions.
- Missing or inaccessible history is shown as unknown/unavailable, never silently substituted with fabricated events.

## 2. Source baseline and constraints

Sources: supplied `OpenLens — Project Overview` (sections 4–11), supplied `spec2.yml` (OpenProject API V3 Stable), and the supplied Agile Metrics reference (GQM, leading indicators, counter-metrics). The API specification documents supported shapes, not the actual instance's modules, permissions or data completeness. The repository and live API have not been inspected for this plan. All new paths, thresholds, priorities and formulas below are proposals unless explicitly identified as existing behavior.

### 2.1 Preserve existing business definitions

| Concept | Existing rule (Project Overview) | Action |
|---|---|---|
| Release Dev Date | `customField25`, falling back to `dueDate` when empty | Preserve for development deadline only |
| Open tickets KPI | Exact status `Open` | Preserve; label `Open status` or clarify tooltip |
| Member Completed | Status `Done` or `Developed` | Preserve existing contract; audit how completion dates are derived |
| Overdue | open/pending/inProgress and development deadline before today; QC and later excluded | Preserve; label `Development overdue` |
| Completion rate | rounded done / (total − cancelled); no denominator → unavailable | Preserve; label as mapped completion, not customer acceptance |
| Open development workload | Task/Bug in open/pending/inProgress; excludes QC, done, cancelled | Preserve; label `Remaining development workload` |
| Stuck | not Done/Cancelled/Closed and no update for >2 days | Preserve legacy metric initially; relabel as inactivity proxy and add separate stage aging |
| Release Dev warning | custom release date within configured warning window (default 2 days) or past, not 100% done | Preserve existing ticket highlight; distinguish from new risk rules |
| Team breakdown | exclusive type and status buckets; Active = inProgress + review | Preserve reconciliation; expose review separately in new detail views |
| Burnup/CFD | shared daily Task/Bug snapshots; Completed = Done band; cancelled excluded | Preserve shared computation and test daily equality |

### 2.2 Existing status mapping (case-insensitive)

| CFD stage | Task/Bug statuses |
|---|---|
| Backlog | Open, New |
| Pending | Pending, On hold |
| In Progress | In Progress, Developing, Reopen |
| QC | Resolved, In Review, In Reviewed, Need to Review, Reviewed |
| Done | Developed, Done, Confirmed, Closed |
| Excluded | Cancelled, Rejected |

Existing all-type groups add User Story statuses: `In Specification`, `Specified`, `Ready` to open; `Ready to Demo`, `Deployed Demo`, `Ready to SAT`, `Done SAT`, `Deploying`, `Ready to Live` to review; `Deployed Live` to done. Unlisted statuses fall back to `isClosed` (closed → done, otherwise → inProgress) in status groups, while CFD falls back to Backlog. CFD also has an Unknown stage for missing history. These are documented differences, not permission to silently harmonize them. Flag unrecognized mappings and obtain approval before changing legacy behavior.

### 2.3 Establish separate milestone contracts before quality analytics

Do not infer that `Developed` always precedes or follows QC. Confirm actual transitions for each work type with PM/BA/Dev/QC and representative activity histories. Establish explicit status-ID sets and transition rules for: work started, development handoff, QC entry, QC pass, QC fail/return, final acceptance, release, cancellation and reopen. Record the mapping version and effective date. A status that is closed in OpenProject is not automatically a successful delivery. If final acceptance is not recorded at Task/Bug level, report development completion for Task/Bug and acceptance at User Story/release level; do not invent ticket-level acceptance.

## 3. Metric contracts shared by all phases

- **Population:** selected instance/project, authorized tickets, explicit work types, hierarchy policy and milestone perspective. Never sum parents and children as equivalent effort without a declared rule. Use leaf work items for effort rollups where appropriate.
- **Time:** configure project reporting timezone (proposed default Asia/Ho_Chi_Minh if confirmed); use half-open intervals [start, end), with local calendar day/week boundaries. Current views use an explicit as-of timestamp; history views reconstruct as of selected date. Mark partial days/weeks.
- **Events vs snapshots:** event metrics count transitions or distinct work items as specified; snapshot metrics count state at a point in time. Current status must never be backfilled to creation date. Include tickets created before the reporting window if they are in scope or have relevant events in it.
- **Completion:** declare first, latest or each completion transition. Proposed throughput counts distinct items reaching the selected milestone per bucket; repeated completion in different buckets can occur and is not equal to net Done growth. Show reopens and cancellation separately; document policy in tooltip.
- **Missing data:** return null/unavailable for missing timestamps, denominators or capacity. Zero means observed zero. Show eligible count, known count, excluded count and coverage for each metric. Distinguish unknown history from unmapped status and permission failure.
- **Drill-down:** every count/rate provides ticket IDs and, where applicable, event IDs; numerator/denominator drill-downs use identical filters. Include last refresh, source, date range, milestone and units.
- **Fairness:** use team-level metrics for improvement; individual metrics are role-specific signals, not automatic judgments. Count bugs assigned for fixing separately from confirmed causal attribution. No inference of inactivity from lack of ticket updates.

## 4. Implementation sequence

### Phase 0 — Audit and data foundation (blocking prerequisite)

1. Read `AGENTS.md`, `CLAUDE.md`, `GLOSSARY.md`, architecture and streaming guides; review `knowns task list --plain` and existing plans. Run GitNexus impact analysis before changing shared functions. Locate existing metrics, fixtures and status-history cache.
2. Run existing checks (`check-member-breakdown.ts`, `check-workload.ts`, `audit-burnup-cfd-live.mjs` with authorized credentials), lint, type check and build. Record baseline results and known failures. Do not print credentials.
3. Sample actual Work Package and Activities responses across Task, Bug, User Story, reopen, cancellation, reassignment and deadline changes. Confirm history completeness, initial states, activity timestamp semantics, locale, pagination and permissions. Verify customField25 type and semantics. Confirm actual QC/acceptance transitions with stakeholders.
4. Define shared reporting context and normalized event types. Reuse `core/openproject/status-history-cache.ts`; inspect whether it stores full events or only derived status history. Extend rather than duplicate. Preserve raw activity evidence where authorized.
5. Add metric-specific coverage, shared milestone mappings and explicit unknown handling. Keep legacy metrics stable and add regression fixtures before adding pages. Confirm whether legacy Stuck and warning rules intentionally differ from status groups.
6. Add a decision record for confirmed workflow, date rules, completion/reopen policy, hierarchy, thresholds and role attribution. Do not activate unsupported metrics.

**Exit gate:** Existing checks pass or documented failures are approved; live response samples validate event extraction; daily Burnup Completed equals CFD Done and total equals sum of bands for the same population; status definitions are approved; unknown cases are testable.

### Phase 1 — Daily Monitor (first user-visible release)

**Proposed route:** `/pm/daily` under Manager mode; Member mode may reuse filtered components later.

| Metric | Definition / input | Presentation |
|---|---|---|
| Created today | Distinct tickets created in selected local day (`createdAt`) | KPI + list |
| Started today | Distinct tickets entering configured work-start milestone for first time that day | KPI + list |
| Dev handoffs today | Distinct tickets reaching configured development handoff milestone that day | KPI + list |
| Accepted today | Distinct tickets reaching verified final acceptance milestone; unavailable otherwise | KPI + list |
| Returned/reopened today | Distinct tickets with verified return/reopen event; separate counters | KPI + list |
| Remaining development | Existing open/pending/inProgress Task/Bug population | KPI |
| Remaining mapped work | All-type open + pending + inProgress + review, excluding cancelled | KPI; not necessarily final delivery backlog |
| Due today/tomorrow | Unfinished development work with effective development deadline on selected dates | Exception list |
| Development overdue | Existing overdue logic, as-of reporting date | Exception list |
| Newly overdue | Became overdue since prior local day, with historical state and deadline evidence | Exception list; unknown if missing |
| No status movement | Started unfinished tickets with no stage movement for configured period | Exception list; not a productivity score |
| Daily movements | Ordered normalized events with ticket, before/after, actor and owner if known | Activity timeline |

Implementation: reuse Manager project picker and SSE infrastructure, add daily report domain computation, separate snapshots from event counts, provide previous-day and rolling seven-day navigation, and include member filters and click-through. Prioritize exceptions over a long activity feed. Do not automatically infer new blockers from Pending alone.

**Acceptance:** local midnight boundaries correct; event actor differs from assignee when appropriate; pre-window tickets appear if relevant; duplicate activities do not inflate counts; no-history state is visible; same filters return identical drill-down counts; daily page loads progressively and identifies partial results.

### Phase 2 — Progress and bottleneck analytics

**Proposed route:** `/pm/flow` (reuse existing charts rather than duplicating computation).

| Metric | Contract | Visualization |
|---|---|---|
| Daily/weekly throughput | Distinct work items reaching declared milestone per bucket | Bars + rolling trend |
| Inflow vs outflow | Entries into scope vs exits by completion; show reopen, cancelled and scope transfers separately | Grouped bars |
| Net backlog movement | Ending unfinished − opening unfinished; reconcile with actual state/scope events | Trend |
| Current WIP | Started, not yet reaching selected finish milestone and not cancelled; includes waiting after start | KPI + stage/member breakdown |
| Current stage age | as-of − latest known entry into current stage | Aging table/scatter |
| Work item age | as-of − first actual work-start event for unfinished items | Aging scatter |
| Time in status | Sum of observed intervals in each stage, including repeat visits; clip to reporting interval when reporting period occupancy | Median/P85 by stage |
| Cycle time | Selected completion event − first actual start for defined lifecycle; specify reopen policy | Scatter + P50/P85 + sample size |
| Lead time | Completion event − createdAt | Rename existing creation-to-close chart after confirming timestamps |
| Pending duration | Sum of Pending intervals; not automatically blocked time | Trend/list |
| Blocked work | Explicit blocker status or verified unresolved blocking relation | List with predecessor and impact |
| WIP-limit breach | WIP exceeds team-configured stage/member limit | Alert |

Maintain existing Burnup and CFD contracts; add separate end-to-end views only if milestones are verified. Compare cycle time for similar work classes; report elapsed calendar time by default, optional working-day view using verified calendar. Scheduled `startDate` is not actual start; `updatedAt` is not completion. Time in stage is elapsed residence, not active labor. Display ongoing stage age separately from completed intervals. Set aging thresholds from comparable historical cycle-time distributions or team-approved defaults; no universal red/green thresholds.

**Acceptance:** known example lifecycle calculates correct repeated-stage durations; reopened work does not disappear from relevant WIP; unknown initial state produces partial coverage, not a fabricated start; cancelled work excluded consistently; snapshot and event counts reconcile according to their different contracts.

### Phase 3 — Workload and capacity (early warning)

**Upgrade existing `/workload` and Manager summary.** Keep legacy Task/Bug development workload with exact population. Add separate all-type remaining, WIP and QC queue views. Do not label all assigned tickets as active work.

| Metric | Contract |
|---|---|
| Assigned remaining | Count unfinished tickets by current assignee and declared perspective |
| WIP/member | Started unfinished items by current responsible owner (unassigned shown separately) |
| Aging/overdue by member | Count eligible tickets crossing explicit stage age/deadline thresholds |
| Priority load | Unfinished items by priority, deadline and type |
| Unassigned remaining | Unfinished tickets without assignee; distinguish planned backlog from committed work |
| Estimated remaining effort | Sum confirmed remaining estimates; if no explicit remaining value, use approved estimate model with coverage and label as proxy |
| Available capacity | Project-allocated hours for same horizon, less leave and other commitments; configurable if not available from source |
| Capacity load | Remaining effort scheduled for horizon / available hours × 100; >100% means estimated overallocation, not proven personal underperformance |

Use `estimatedTime`, `spentTime`, optional Time Entries, and work schedule only when populated. The supplied WorkPackageModel does not document a standalone remaining-effort field; do not assume one. Do not clamp estimate minus spent to zero and present it as reliable remaining work when an unfinished item has exceeded its estimate. Allow explicit revised estimate or unknown. Do not infer individual availability from global working calendar or membership. Use a configurable capacity table only after approval; include cross-project allocation or label result as project-only. Missing capacity or effort means overload risk based on count/aging, not a numerical utilization percentage.

**Acceptance:** 65h scheduled / 40h available = 162.5% estimated load; zero or unknown capacity returns unavailable and an explanatory warning; completed/cancelled work excluded from remaining load; hierarchy does not double-count estimates; assignee filters and totals reconcile.

### Phase 4 — Quality analytics

**Proposed route:** `/pm/quality`. This phase depends on verified QC decision and acceptance milestones from Phase 0. Keep development rework, post-acceptance reopen and production defects separate.

| Metric | Proposed contract | Prerequisite |
|---|---|---|
| First-pass acceptance rate | Items whose first QC decision is pass / items with observed first QC decision × 100 | Verified first QC decision history |
| First-pass return rate | Items whose first QC decision is return / same denominator × 100 | Same cohort as first-pass acceptance |
| Rework rate | Distinct items in a QC-decision cohort returned at least once within a declared observation window / eligible items in that cohort × 100 | Full decision history; disclose immature cohorts |
| Rework frequency | Count verified return events per item or per period | Event history; separate from distinct-item rate |
| Reopen rate | Distinct items accepted in a cohort and reopened within a fixed follow-up window / accepted cohort with sufficient observation × 100 | Acceptance/reopen history; proposed window 14 days, configurable |
| Bug inflow | Distinct Bug items created in period | createdAt and work type |
| Bug resolution | Distinct Bugs reaching configured resolution milestone in period | Completion event history |
| Bug backlog | Unfinished Bugs at as-of date | Status and type |
| Bug resolution lead time | Resolution event − createdAt | Verified resolution event |
| Bug resolution cycle time | Resolution event − actual work start | Verified start and finish |
| Confirmed defect rate | Eligible delivered items linked to at least one confirmed attributable defect / eligible delivered items with adequate observation × 100 | Verified defect linkage, attribution and observation coverage |
| Escaped defect rate | Confirmed defects detected after production release / confirmed defects detected across declared comparable test + production population × 100 | Detection environment, release linkage and classification |
| Rework effort ratio | Logged rework hours / total eligible logged hours × 100 | Reliable time logging and explicit rework classification |

First-pass return and acceptance sum to 100% only when all eligible decisions are mutually exclusive and binary; unknown/cancelled outcomes must be disclosed. A backward transition is a workflow return signal, not proof of a defect. A reopened ticket can reflect a requirement change. Bug priority is not severity unless the project explicitly uses it that way. Do not present Bug count / all tickets as a defect rate; it is work-type distribution.

**Quality attribution and root cause:** Introduce optional configurable OpenProject custom fields or verified relations for affected work item, detection environment, confirmed root cause, responsible contributor(s), rework reason, severity and acceptance decision. Discover actual field IDs via schema endpoint; never hardcode illustrative custom field numbers. Proposed categories: implementation defect, requirement gap/change, regression, environment, test issue, duplicate, external dependency and unknown. Obtain approval before adding fields or modifying workflow. Keep evidence-backed attribution, allow multiple contributors, and leave unresolved cases unassigned. Show defects found and defects fixed as separate contributions; do not blame the current bug assignee or transition actor.

**UI:** weekly bug inflow vs resolution, current bug backlog by priority/severity, quality trends with numerator/denominator and sample size, QC returns by reason, first-pass outcome, defect resolution aging, and drill-down to event/defect evidence. If attribution or history is insufficient, display unavailable rather than a misleading 0% defect rate.

**Acceptance:** a ticket returned twice counts once in distinct-item rework rate and twice in event frequency; a requirement-change return is labeled separately; a Bug assigned to a fixer is not attributed as their defect; no QC decisions yields unavailable; immature reopen cohort is identified; rate numerator never exceeds denominator; all rates can be traced to eligible ticket IDs.

### Phase 5 — Delivery reliability and member detail

**Proposed route:** `/pm/members/[id]` accessible from Team Breakdown; add delivery reliability widgets to existing Team Overview.

| Metric | Contract |
|---|---|
| On-time development delivery | Development handoffs on/before original agreed Release Dev Date (fallback dueDate at commitment) / eligible handoffs with known committed date × 100 |
| On-time end-to-end delivery | Final acceptance on/before separately agreed delivery deadline / eligible accepted items with known deadline × 100 |
| Deadline slippage | Difference between original committed deadline and latest agreed deadline; retain change history |
| Planned vs completed | Completed original committed scope by period end / original commitment; added/removed work shown separately |
| Member throughput | Items reaching role-specific milestone under verified ownership at that event |
| Member quality | Role-specific eligible QC/acceptance cohort with verified ownership; confirmed attributable defects reported separately |
| Member flow | WIP, current stage age, cycle time, blocked/pending and workload signals |

For on-time metrics, use date-only deadline through the end of its local day; store committed dates or reconstruct from history. If only current due date is available, label `On-time vs current deadline (proxy)` and do not combine it with baseline reliability. Overdue open work is a separate leading indicator, not the complement of on-time completed work. Commitment reliability requires sprint or period baseline snapshots; sprint membership now is not historical commitment.

Role-specific measures: Developer—handoffs, implementation returns, cycle time, on-time development; BA—readiness at handoff, requirement-related returns and specification milestones; QA/QC—testing turnaround, decisions and verified escaped-defect analysis; PM/PO—commitment, unresolved dependencies, acceptance delay and scope change. Use project-specific role configuration; membership roles may not reflect actual duties. Avoid direct comparisons across roles, ticket sizes and work classes. Display sample size, confidence limitations and period trends rather than rankings. No automatic HR decisions.

For historical attribution, preserve separate `actorId`, `assigneeAtEvent`, `responsibleAtEvent`, and verified contribution/causal attribution. Use explicit unknown if missing. Keep current-assignee workload independent from historical contribution. Allow managers to inspect source evidence and discuss context with members.

**Acceptance:** reassignment after delivery does not transfer historic credit; QA changing status does not become development owner; no denominator yields unavailable; late completion remains late against original deadline even if due date subsequently moved; role-specific views and permissions are enforced.

### Phase 6 — Forecasting and continuous improvement (optional, after validation)

Add SLE (service level expectation) derived from comparable historical cycle time, work item age alerts against SLE, release/sprint progress by hierarchy or version, and probabilistic throughput forecasting. Use sufficient representative history, explicitly report observation window, assumptions, uncertainty and material changes in scope/capacity. Do not forecast from an isolated batch-closing spike without investigating it. Add team health and customer satisfaction only with appropriate survey/feedback data; ticket activity cannot measure morale or business value. These enhancements are not prerequisites for the daily management MVP.

**Acceptance:** forecasts show ranges/probability rather than guaranteed dates; unsupported inputs disable forecasts; historical backtesting and review are documented.

## 5. API capability and synchronization plan

The following GET endpoints and model fields are documented in the supplied `spec2.yml`. Confirm actual availability and permission on the target instance before implementation.

| Source | Fields / use |
|---|---|
| `/api/v3/work_packages`, `/api/v3/work_packages/{id}` | id, createdAt, updatedAt, startDate, dueDate, estimatedTime, spentTime, storyPoints, percentageDone, description, status/type/assignee/responsible/priority/project/parent/children links, custom fields |
| `/api/v3/work_packages/{id}/activities`, `/api/v3/activities/{id}` | Activity id, version, createdAt, updatedAt, details, comment, user/work package links; verify exact payload |
| `/api/v3/statuses` | id, name, isClosed, isDefault, excludedFromTotals; use mapping with existing business rules |
| `/api/v3/time_entries` | hours, spentOn, links to user/entity/project/activity; optional startTime/endTime depending on configuration |
| `/api/v3/relations` | type, reverseType, lag, from/to links; current dependency evidence |
| `/api/v3/memberships` | project membership and roles, subject to permissions; not capacity |
| `/api/v3/days`, `/api/v3/days/week`, `/api/v3/days/non_working` | working calendar; not personal availability |
| `/api/v3/projects/{id}/sprints`, `/api/v3/sprints/{id}` | sprint name, startDate, finishDate, membership via work package link; verify instance support |
| `/api/v3/projects/{id}/versions` | release/version linkage |
| `/api/v3/work_packages/schemas/{identifier}` | project/type-specific schema and custom fields |

Activity `details` is documented as Formattable content, not a guaranteed structured old/new status event. Inspect real payloads, localization and formatting; prefer stable IDs when available. Do not use fragile English-only text parsing without fixture coverage and unknown fallback. Use activity IDs/version and deterministic ordering; verify whether edited activities or grouped changes alter event semantics. The work package schema does not expose standard actual start/completion timestamps. Do not substitute `updatedAt` or scheduled `startDate`.

Start with existing paginated fetching and status-history cache. Extend cache to normalized events if needed. Use bounded concurrency, pagination completeness, retries/backoff, cancellation and refresh indicators. Never perform unbounded per-ticket requests from the browser. Inspect cache lifetime, invalidation, instance and authorization scoping. Cache access must not cross users/permission contexts. Handle 401/403/404, timeouts, deleted/moved work packages and partial history without counting inaccessible tickets as zero. Distinguish visible scope from full project scope. Consider durable snapshots only when historical commitment, deadline, ownership or relation history cannot be reconstructed reliably; obtain architecture approval before adding persistence. No new database or background synchronization infrastructure is required by default for MVP.

## 6. Architecture and implementation conventions

Retain the documented dependency direction `app → feature → components → core` and pure domain functions (no React/Next imports). Keep tokens server-side in HTTP-only cookies, and do not expose raw activity comments unnecessarily. Enforce Manager-mode authorization server-side; UI mode switching alone is not access control. Follow existing API client facade and real/dummy adapters. New endpoints must work with authorized live data and deterministic dummy fixtures.

Suggested structure (adapt to existing conventions after impact analysis):

```text
core/domain/metrics/
  reporting-context.ts
  daily-activity.ts
  delivery.ts
  flow-aging.ts
  quality.ts
  capacity.ts
  reliability.ts
  coverage.ts
core/openproject/
  activity-normalizer.ts
  status-history-cache.ts    # extend existing implementation
feature/pm/                 # reuse existing components
feature/daily-monitor/
feature/flow-analytics/
feature/quality-analytics/
feature/member-performance/
```

Proposed normalized event contract:

```ts
type NormalizedEvent = {
  ticketId: number;
  activityId: number;
  sequence: number;
  occurredAt: string;
  kind: 'status' | 'assignee' | 'deadline' | 'scope' | 'other';
  before: string | null;
  after: string | null;
  actorId: number | null;
  assigneeAtEvent: number | null;
  confidence: 'known' | 'partial' | 'unknown';
};
```

This is conceptual, not a mandated schema. Null must not conflate known unassigned with unknown history: add explicit state/coverage metadata in the implemented model. Keep raw evidence reference and mapping version. Metric results should contain value, unit, as-of/range, population, eligible/known/excluded counts, warnings and drill-down identifiers. Reuse shared computations for chart and list; do not compute inconsistent copies in UI components. For progressive loading, label provisional values and only mark final after all required pages/history resolve or an explicit partial-data state is emitted.

## 7. UX and navigation

| Page | Focus | Change |
|---|---|---|
| Team Overview `/pm` | Project health, progress, key exceptions | Preserve charts; add Remaining Work and coverage, clarify development perspective |
| Daily Monitor `/pm/daily` | Today/yesterday movements, due items, aging and blockers | New; highest daily-use priority |
| Flow Analytics `/pm/flow` | WIP, age, time in stage, cycle time, inflow/outflow | New; reuse Burnup/CFD components where useful |
| Workload `/workload` | Outstanding assignments, WIP, capacity risk | Upgrade existing page |
| Quality Analytics `/pm/quality` | Returns, reopen, defects and acceptance | New; gated by data coverage |
| Member Detail `/pm/members/[id]` | Role-specific trends and exceptions | New; drill-down from Team Breakdown |
| Settings | Status/milestone mapping, thresholds, capacity | Extend only after business approval |

Default daily view: selected local date, previous day comparison, project/member filter, top exceptions, current WIP by stage, daily movement by member and recent events. Use existing dark/light theme and chart help dialogs. Every chart should state units, population, milestone and time window. Provide empty, loading, partial and permission-denied states. Keep overview concise; detailed analytics belong in dedicated views. All new routes are proposed, not existing functionality.

## 8. Regression and acceptance test matrix

Use deterministic fixtures and extend the existing scripts; introduce a test framework only if approved. Validate pure domain functions first, then API integration, UI drill-down and permissions. Run live audit read-only when authorized.

| ID | Scenario | Expected result |
|---|---|---|
| T01 | Open, Pending, Active, QC, Done, Cancelled sample | Legacy buckets and workload unchanged; remaining mapped work reconciles |
| T02 | customField25 present, empty, malformed | Valid custom date wins; empty uses dueDate; malformed flagged per approved rule |
| T03 | QC ticket past development deadline | Not development overdue under legacy rule |
| T04 | Cancelled and Rejected | Excluded from completion denominator and flow per existing rule |
| T05 | Daily Burnup/CFD same population | Completed equals Done; scope equals band sum each day |
| T06 | Missing historical status | Unknown/partial; no invented creation-to-Done history |
| T07 | Duplicate and out-of-order events | Deterministic sort/dedup; no inflated throughput |
| T08 | Ticket created before date window, moves today | Count movement today; no false creation |
| T09 | Events around local midnight/week boundary | Exactly one correct bucket; partial period labeled |
| T10 | Work starts day 2, completes day 7, created day 0 | Cycle 5 days, lead 7 days |
| T11 | Two visits to QC lasting 2 and 3 days | Total observed QC residence 5 days |
| T12 | Comment/update without status change | Stage age unaffected; stale-update indicator may change |
| T13 | Done → Reopen → Done | Snapshot and throughput follow declared reopen policy; no silent double counting within bucket |
| T14 | QC returns same item twice | One distinct returned item, two return events |
| T15 | QC return due to changed requirement | Workflow return counted, not automatically implementation defect |
| T16 | 8 first-pass accepts, 2 first-pass returns | 80% acceptance, 20% first-pass return with n=10 |
| T17 | No decisions or missing capacity | Unavailable, not 0% |
| T18 | 65h remaining / 40h available | 162.5% estimated capacity load |
| T19 | Estimate 8h, spent 10h, unfinished | Remaining effort unknown or explicitly revised; not automatically zero |
| T20 | Reassignment after completion | Historic contribution remains with verified event-time owner |
| T21 | QA actor reopens ticket assigned to developer | Actor and owner distinct; no causal blame assigned automatically |
| T22 | Bug assigned to fixer different from originator | Fixed count separate from attributable defect count |
| T23 | Original deadline missed, later deadline extended | Baseline on-time result remains late |
| T24 | Parent estimate includes child estimates | Effort rollup avoids double-counting |
| T25 | Multi-page API returns duplicate or partial data | Dedup; completeness warning; no final verified totals until resolved |
| T26 | Permission denied / switched instance or user | No cross-context cache leakage; unavailable/partial result |
| T27 | Click rate numerator/denominator and chart segment | Exact eligible ticket populations match displayed values |
| T28 | Unknown or renamed status | Existing fallback preserved and diagnostic emitted; new quality milestone not inferred |
| T29 | Sprint scope added after kickoff | Added work separate from original commitment |
| T30 | Reopen cohort with insufficient follow-up | Mark immature/exclude per policy; disclose coverage |

## 9. Execution backlog and release gates

| Order | Work package | Priority | Dependency |
|---|---|---|---|
| 1 | Audit current contracts and live data | P0 | None |
| 2 | Normalize history and approve milestone mappings | P0 | 1 |
| 3 | Shared coverage and regression fixtures | P0 | 1–2 |
| 4 | Daily Monitor and deadline exceptions | P0 | 2–3 |
| 5 | WIP, stage age, work item age, cycle/lead time | P0 | 2–3 |
| 6 | Workload upgrade and overload risk | P0 | 3; capacity data for ratio |
| 7 | Quality return/reopen/first-pass analytics | P0 | Verified QC history |
| 8 | Bug trends and confirmed defect attribution | P1 | 3, 7; additional fields for attribution |
| 9 | On-time delivery and role-specific member details | P1 | 2–8, deadline/owner history |
| 10 | Commitment snapshots, release progress, forecasting | P2 | Validated stable data |

P0 = essential to daily management MVP; P1 = deeper reliability/quality; P2 = optional expansion. These priorities are recommendations, not approved Knowns tasks. Phase order can be adjusted to parallelize current-state features, but do not bypass data gates. No delivery dates or engineering estimates are asserted before repository inspection.

### Definition of Done for each increment

- Approved metric contract and workflow mapping; source fields and limitations documented.
- Existing domain checks pass; new regression tests cover success, missing data, boundary cases and reconciliation.
- Live or representative authorized API response validated; dummy mode updated.
- All drill-down lists reconcile; partial data and freshness are visible.
- No regressions in Member/Manager scope, authentication, existing charts or SSE loading.
- `pnpm lint`, `npx tsc --noEmit`, relevant check scripts, and build pass (or documented approved exceptions).
- Update `GLOSSARY.md`, Project Overview where behavior changes, chart tooltips and Knowns records; run GitNexus change detection before commit per repository instructions.

## 10. Instructions for the coding agent

1. Treat this document as a proposed roadmap, not evidence that the codebase or live API already supports the requested metrics.
2. First perform Phase 0 only. Report relevant file paths, actual metric logic, existing reusable functions, live response evidence, missing fields/history, test baseline and implementation options. Use repository tooling and existing work tracking; do not overwrite ongoing work.
3. Ask the product owner to approve workflow milestone definitions, deadline semantics, quality attribution rules, capacity model and any persistence/custom field changes. Keep existing development definitions unless explicitly approved otherwise.
4. Produce a phase-specific implementation plan and small work packages in Knowns after approval. Implement incrementally and verify each gate. Do not implement all phases in one unreviewed change.
5. Report each phase's changed files, tests, data coverage, remaining limitations and screenshots or example results. Do not claim a metric is reliable solely because its chart renders.

## 11. Final product principle

OpenLens should help the manager decide what to finish, unblock, clarify or redistribute today, and help the team improve delivery quality over time. Balance output metrics (throughput) with flow (WIP/age/cycle time), reliability (on-time delivery), quality (returns/reopens/confirmed defects) and context (capacity and work type). Use metrics to guide inquiry and support, not to reward ticket-count optimization or assign blame without evidence.
