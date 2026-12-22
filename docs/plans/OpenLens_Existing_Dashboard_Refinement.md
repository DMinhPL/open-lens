# OpenLens — Existing Dashboard Refinement Plan

## 1. Objective and scope

Improve the reliability, clarity, consistency, and management usefulness of the existing OpenLens dashboard before developing any new functionality. The reference is the Team Overview screenshot for PoPlay-CMS, 22 September–22 December 2026, and the previously supplied OpenLens Project Overview.

**Scope:** existing Team Overview cards, delivery reliability panel, workload chart, status/type breakdowns, weekly completion, burnup, CFD, throughput, lead/cycle time, and Team Breakdown. Review existing shared logic used by Daily Monitor, Flow Analytics, Quality Analytics and Workload where affected, but do not redesign or add functionality to those modules without inspecting their actual implementation.

**Non-goals:** new pages, new analytics modules, forecasting, new external integrations, a new database architecture, composite employee scores, or changes to OpenProject workflows. Small refinements inside existing sections (labels, tooltips, derived columns, coverage indicators and drill-downs) are in scope.

## 2. Preserve existing business definitions

The earlier Project Overview documents the following rules. Verify them against the current repository and GLOSSARY.md before editing; the latest implementation may have changed.

| Concept | Existing contract to preserve or verify |
|---|---|
| Open Tickets | Exact Open status, not all unfinished work |
| Development deadline | Release Dev Date (`customField25`), falling back to `dueDate` |
| Development overdue | Open, Pending or In Progress group with an expired development deadline; exclude QC and later groups |
| Development workload | Task/Bug only; Open, Pending and In Progress groups; exclude QC, Done and Cancelled |
| Completion rate | Done / (Total − Cancelled), with N/A when denominator is zero |
| Team Breakdown Active | In Progress + Review/QC |
| Remaining work | Open group + Pending + Active, equivalently Total − Done − Cancelled, if groups are exhaustive |
| Task/Bug flow | Daily historical snapshots; Burnup Completed equals CFD Done for the same population and date |
| Done mapping | Previously includes Developed, Done, Confirmed and Closed for Task/Bug; do not assume this means customer acceptance |

Do not silently replace these definitions with generic Agile terminology. Clarify the development perspective versus end-to-end delivery wherever necessary. Review unmapped statuses (including Testing and Reopened variants) and fallback behavior, but obtain approval before changing business classification. Never treat a canceled ticket as successful delivery.

## 3. Phase 0 — Audit and establish a baseline (P0)

1. Read AGENTS.md, CLAUDE.md, GLOSSARY.md, architecture documentation and existing plans.
2. Review Knowns for current decisions and use GitNexus for impact analysis according to repository rules.
3. Locate each visible metric's UI component, API route, domain function, filters and existing tests. Start with `core/domain/pm-stats.ts`, `status-groups.ts`, `cfd-stages.ts`, `flow.ts`, `workload.ts`, `stats.ts`, and `core/openproject/status-history-cache.ts`; verify current paths.
4. Capture a reproducible, sanitized fixture from the same project, reporting period, timezone and permission scope. Export underlying ticket IDs and calculated values, not just screenshots.
5. For each metric document its population, unit, event or snapshot basis, completion boundary, time range, timezone, cancellation/reopen policy, missing-data handling and drill-down behavior.
6. Compare findings to the observations below; classify each as confirmed bug, intentional definition difference, presentation issue, or not reproducible.

**Exit criteria:** existing behavior documented, discrepancies explained with evidence, approved fixes identified, and baseline tests captured. Do not change formulas merely to make screenshot values match.

## 4. Phase 1 — Fix KPI semantics and delivery reliability (P0)

### 4.1 Executive summary cards

| Existing card | Recommendation |
|---|---|
| Team members (20) | Explain membership scope; distinguish roster size from active contributors or available capacity. |
| Open tickets (37) | Rename to `Open Status Tickets` if it counts exactly Open; alternatively retain the name with a clear tooltip. Do not silently broaden the formula. |
| Overdue tickets (20) | Label `Development Overdue` if existing rules apply. Explain deadline precedence and excluded QC statuses. |
| Completion rate (80%) | Show numerator and denominator, cancellation policy and status mapping in tooltip. Clarify that it is ticket-based completion, not business value or schedule performance. |

Optionally show Remaining Work as secondary text within the existing Open card rather than adding another section. Reconcile with Team Breakdown using the same population; exact Open and grouped Open may differ.

### 4.2 Team Delivery Reliability

The screenshot shows baseline on-time 34/112 (~30.4%), current deadline proxy 14/47 (~29.8%), 41 excluded without deadline, 10 slipped items, median slip 4 days and overdue open work 77. These are screenshot observations, not verified source-code results.

- Display percentages alongside counts, not instead of counts.
- Define baseline selection explicitly (original committed deadline or other approved baseline). Do not silently substitute the earliest observed deadline if it is not a valid commitment.
- Keep current-deadline proxy visibly separate; explain that its cohort may differ from the baseline cohort. Never combine or directly compare percentages without cohort alignment.
- Explain whether the 41 exclusions refer to completed tickets or a broader population; expose missing historical deadline/completion data separately if available.
- Define slipped items and median slip from the actual implementation. If slip represents deadline movement, distinguish it from actual delivery lateness. State units and positive/negative treatment.
- Investigate 77 overdue open work versus KPI 20: compare ticket IDs, status eligibility, baseline/current deadline, development/end-to-end scope and as-of date. If both are intended to measure the same population, fix the discrepancy; otherwise label the distinction clearly.
- Make existing counts drillable where feasible using existing ticket-list components.

**Acceptance criteria:** all rates have traceable denominators; zero eligible samples display N/A; differences between overdue counters are documented and reproducible; no missing deadline is treated as on-time.

## 5. Phase 2 — Refine existing workload and breakdown sections (P1)

### 5.1 Open Task and Bug Workload by Assignee

Rename to `Remaining Development Work — Tasks & Bugs` if the documented development-only filter remains applicable. Preserve Task/Bug stacks and Unassigned. The screenshot shows approximately 11 items (4 tasks and 7 bugs); verify exact IDs.

- Explain that QC and other ticket types are excluded intentionally.
- Validate that each bar segment equals its drill-down ticket count and is a subset of the member's remaining work under identical filters.
- Keep workload counts distinct from capacity. Do not label a member overloaded or underutilized solely on ticket count; use existing effort/capacity data only if already supported and reliable.
- Keep bug assignments separate from defect origin or individual quality.

### 5.2 Status Breakdown

Show counts and percentages with an explicit denominator and as-of date. Use readable legends and consistent status colors. Keep native status labels distinct from normalized groups. Ensure unmapped status handling is transparent; do not silently classify unknown history as Backlog. Preserve existing cancellation rules and disclose them.

### 5.3 Ticket Type Overview

Show counts and percentages per type (including Other where appropriate) and reconcile with Team Breakdown. Explain that Bug Ticket Ratio = Bug count / total ticket count is a work-mix indicator, not a software defect rate. Parent stories and child tasks may both be counted; do not imply that mixed ticket counts measure equivalent effort or delivered features.

### 5.4 Team Breakdown

Preserve the existing By Type and By Status structure. Add derived `Remaining` and optionally `Completion %` columns within the existing table if layout permits; otherwise expose them in the member drill-down or tooltip.

Example from the screenshot: Minh Pham has Total 73, Open 2, Pending 2, Active 12, Done 54, Cancelled 3. Remaining = 2 + 2 + 12 = 16; Completion = 54 / (73 − 3) = 77.1%. Development workload is only 4 Task/Bug items because it uses a narrower scope. Verify these values against live fixture IDs.

- Show the scope and as-of timestamp; clarify whether historical reporting uses historical assignees or current assignees.
- Include a totals row and preserve Unassigned as an explicit bucket, not a person.
- Keep overdue as an overlapping subset, not an additional status column in arithmetic totals.
- Ensure all nonzero cells and derived counts drill down to their actual populations where the existing UI supports drill-down.
- Avoid performance rankings across different roles or ticket types; counts are delivery indicators, not employee ratings.

**Acceptance criteria:** each row satisfies type sum = status sum = Total; Remaining + Done + Cancelled = Total; all rows reconcile with the equivalent project totals; same-scope development workload <= Remaining; cancellation-only rows show N/A for completion.

## 6. Phase 3 — Reconcile historical progress and weekly delivery charts (P1)

### 6.1 Completed per Week and Weekly Throughput

Determine the actual issue-type populations, completion-event definitions and week boundaries of both charts. If the difference is all types versus Task/Bug, use titles such as `Weekly Completed — All Work Packages` and `Weekly Throughput — Tasks & Bugs`. If definitions are identical, reuse the calculation and avoid redundant presentation.

- Standardize calendar-week boundaries and project timezone for comparable charts, subject to approval of any existing contract change.
- Mark partial first/last weeks and avoid implying a partial week is a performance decline. The latest screenshot's week beginning 21 December is incomplete.
- Prefer discrete bars or straight line segments; avoid smoothing that visually invents values between weekly counts.
- Distinguish zero activity from incomplete data/loading; expose ticket IDs behind weekly values.
- Define whether reopened work contributes multiple completion events or one unique completed item per period. Do not equate weekly event totals to net Done growth without accounting for reopen, cancellation and scope changes.

### 6.2 Burnup and Cumulative Flow Diagram

Preserve the shared daily snapshot approach. The new charts visually align more closely than earlier versions, but verify exact daily values rather than trusting their appearance.

For every date and identical ticket population:

```text
Burnup.total = sum(CFD stage counts)
Burnup.completed = CFD.Done
Burnup.remaining = Burnup.total - Burnup.completed
```

Check scope membership and cancellation policy, historical status reconstruction, timezone/day boundaries, changes after reporting end, duplicate events and reopened tickets. Unknown stages must remain explicit when the historical state cannot be determined. A snapshot-based Done count can decrease after reopen or scope removal; do not force monotonicity.

Improve existing chart tooltips: show date, total, Done, remaining, each CFD stage count and unknown count. Explain that widening stage bands suggest accumulation, not proof of a bottleneck; investigate with the existing Flow Analytics section. Use the same labels/colors and accessible contrast across both charts.

**Acceptance criteria:** exact daily reconciliation on fixtures; historical events after cutoff never leak backward; partial weeks and unknown states clearly marked; no inconsistent duplicate completion logic across charts.

## 7. Phase 4 — Improve lead time, cycle time and data confidence (P1)

### 7.1 Task & Bug Lead Time

Verify actual calculation and completion boundary. Intended definition: observed completion timestamp minus creation timestamp. Retain `approximate` only if a genuine proxy is used and identify the proxy. Never silently substitute updatedAt for completion. Label development lead time if the completion boundary is Developed rather than accepted/delivered.

### 7.2 Task & Bug Cycle Time

The screenshot still contains `Approximate: creation to close, not time-in-status` under Cycle Time, conflicting with the apparent observed-start calculation. Verify the code before changing the subtitle.

If actual start-to-finish is implemented, use:

```text
Elapsed time from observed work start to completion.
Cycle time = observed completion timestamp - observed work-start timestamp
```

Specify first/last start, completion boundary, reopen policy, elapsed calendar versus business days, precision and percentile method. Elapsed cycle time is not active effort or the sum of only productive statuses. Exclude unknown or invalid intervals and show exclusion counts; do not impute start dates from scheduled start or creation dates.

Explain P50 (median), P85 (historical 85th percentile), sample size and missing-start count. Screenshot: P50 1 day, P85 6.2 days, n=125, missing observed start=52. If the two cohorts are exhaustive and mutually exclusive, eligibility coverage = 125/177 = 70.6%; verify this denominator first. Use existing chart overlays and tooltips to communicate these values. Do not present P85 as a guarantee or an individual performance target.

### 7.3 Historical Data Coverage

The screenshot displays History 242/242 tickets. Clarify whether this means fetched, processed, or successfully reconstructed histories. Separate, within existing subtitles/tooltips:

- History fetch/processing coverage: fetched or processed / requested tickets (state which).
- Historical state coverage: known states / eligible states at a specified snapshot or explicitly defined interval.
- Metric eligibility coverage: usable samples / eligible population for the particular metric.

Display N/A when denominators are zero. A fully fetched history does not guarantee that all start, completion or baseline events are present. Do not show missing evidence as zero time or successful completion.

**Acceptance criteria:** subtitles match verified formulas; percentiles are reproducible; missing starts and missing completions handled explicitly; coverage numerators and denominators traceable; no future events or negative durations included.

## 8. Phase 5 — UI consistency and usability pass (P2)

- Use consistent section naming, units, date formats, status colors and percentage rounding. Distinguish exact Open, grouped Open, remaining work and development workload.
- Put definitions, formulas, scope, exclusions and sample sizes in the existing help dialogs/tooltips, not long paragraphs on the main dashboard.
- Maintain readable chart legends, axis labels and table headings. Improve contrast over the current background image; use sufficiently opaque surfaces, especially for Team Breakdown.
- Preserve click-through behavior and filters; show active project/date scope, data freshness, loading, partial results, empty and error states distinctly.
- Investigate the visible red `1 Issue` development indicator using actual diagnostics; the screenshot does not identify its cause. Verify production build behavior rather than hiding the indicator.
- Review existing Daily Monitor, Flow Analytics, Quality Analytics and Workload only for regressions caused by shared metric changes. Their detailed UI was not supplied, so do not assume specific defects or redesign them under this plan.

## 9. Regression test checklist

Extend the existing check scripts or current test framework rather than introducing a new framework solely for this plan. Include deterministic fixtures for:

1. Exact Open vs grouped Open and Remaining.
2. Development workload excludes QC, Done, Cancelled and non-Task/Bug items.
3. Unassigned items reconcile with project totals.
4. Release Dev Date overrides dueDate; fallback works; neither date means not eligible for overdue.
5. Due today is not overdue until the approved cutoff; project timezone is respected.
6. QC and later stages excluded from development overdue under existing rules.
7. Delivery reliability overdue counter difference explained using exact ticket IDs.
8. Baseline versus current deadline proxy with a changed deadline and a missing baseline.
9. Zero-denominator completion and on-time rates display N/A.
10. Cancelled items excluded from completion denominator.
11. Team Breakdown type/status sums and Minh example (73/54/3 => 16 remaining).
12. Status variants, unmapped statuses and approved fallback behavior.
13. Burnup/CFD equality for every snapshot date.
14. Reopened ticket and canceled/removed scope behavior.
15. Weekly bucketing across timezone boundaries and partial weeks.
16. Completion-event deduplication and historical assignee changes.
17. Lead time and actual cycle time with different creation/start dates.
18. Missing observed start, missing completion, invalid timestamps and zero-duration valid samples.
19. Percentile calculations for small and larger samples and coverage reconciliation.
20. Drill-down IDs match cards, chart segments and table cells; filter changes do not retain stale data.
21. Progressive loading does not present partial counts as final results.
22. Cache and API permission isolation across users/instances for shared data access.
23. Existing pages and modes continue to work; lint, type check, build and current domain checks pass.

## 10. Implementation order and definition of done

| Phase | Priority | Deliverable |
|---|---|---|
| 0 | P0 | Metric inventory, fixture and evidence-based discrepancy report |
| 1 | P0 | Clear KPI contracts and reconciled delivery reliability |
| 2 | P1 | Accurate workload, status/type breakdowns and member table |
| 3 | P1 | Consistent historical and weekly charts |
| 4 | P1 | Verified lead/cycle time and transparent coverage |
| 5 | P2 | UI polish, shared-module regression checks and final documentation |

Complete one phase at a time. For each phase, record changed files, before/after behavior, approved definition changes, test evidence, remaining limitations and Knowns task status. Update GLOSSARY.md and existing metric help text together with implementation. A phase is done only when the approved metric contracts, reconciliation checks, drill-down behavior and regression checks pass.

### Agent instruction

Start with Phase 0 only. Inspect the real repository and actual API responses using authorized read-only access. Return a concise audit and proposed changes for approval before altering calculation rules. Reuse the existing architecture and UI components. Prioritize accuracy and clarity over adding charts. Do not implement new modules or speculative analytics under this plan.

## 11. Evidence and limitations

This plan is based on the user-provided Team Overview screenshot and earlier Project Overview/business definitions, not a direct inspection of the latest source code, live OpenProject responses or the contents of other dashboard pages. Screenshot-derived figures are approximate where chart values are not labeled. Previous manual totals are not authoritative; reconcile exact exported IDs and values before using them as test fixtures. Proposed labels, priorities and optional derived columns are recommendations rather than confirmed requirements. Preserve approved existing behavior unless an actual defect or explicitly approved definition change justifies modification.
