# OpenLens Dashboard Refinement — Phase 0 Audit

**Date:** 2026-12-22 · **Plan:** `docs/plans/OpenLens_Existing_Dashboard_Refinement.md` (Phase 0 only) · **Repo HEAD:** `b786c5e` + uncommitted delivery help-text change in `feature/pm/pm-page.tsx`
**Status:** Approved 2026-12-22 by the owner (Minh Pham): every recommendation in §7 (D1–D8) is accepted as written, and Phase 1 (R1–R3) is authorised. Later phases still need their own go-ahead.

## 1. Summary

Every Team Overview number in the plan's screenshot was reproduced exactly from live data: 37 / 20 / 80%, delivery 34/112, 14/47, 41, 10, 4 days, 77, cycle time n=125 with 52 excluded, and History 242/242. The structural checks pass:

- Team Breakdown: type sum = status sum = Total on every row.
- Burnup equals CFD on every day.
- The workload chart is a subset of each member's Remaining.

The audit confirms **three defects that change visible numbers today**:

1. **"Overdue open work" (77) counts finished and cancelled tickets.** 35 Confirmed Bugs and 31 Cancelled Tasks/Bugs are included. Under the existing overdue rule the value is **10**.
2. **"Baseline on-time" includes 27 tickets that had no deadline when work started.** The code uses today's deadline as the "original" one. The baseline cohort should be about 85, not 112.
3. **"Completed per week" is dated by the ticket's last update, not by its completion.** All 296 finished tickets fall inside the range, and 61 of them are dated 8 Dec, which looks like a bulk edit. So the December spikes (102, 105) are not delivery.

Several latent defects do not affect this project's numbers today but will when data is incomplete (§5.2). There are also a number of labelling and presentation issues (§5.4). Eight owner decisions are needed before implementation (§7).

## 2. Evidence and method

| Item | Detail |
|---|---|
| Live fixture | PoPlay-CMS (project 2145), range 2026-09-22 → 2026-12-22, captured 2026-12-22. Read-only GETs; the token is read in-process from the existing out-of-repo file and never printed. Population: 409 work packages (163 User story, 154 Task, 88 Bug, 2 Epic, 2 Feedback), 20 members, history fetched for all 409, exactly as `pm-report-stream/route.ts` does. |
| Fixture path | The fixture builds the report through the same `computeProjectManagerReport` call as the route. It also classifies every ticket (status group, CFD stage, Team column, KPI-overdue and delivery-overdue flags) and exports each Task/Bug's status and deadline events. |
| Sanitising | Subjects removed; people replaced by aliases. The script, the fixture and the private alias map are in the session scratchpad, **not committed** (see decision D8). |
| Offline checks | All existing domain checks for these metrics pass: check-member-breakdown, check-workload, check-workload-report, check-cfd-stage-mapping, check-phase0-rules, check-delivery-report, check-flow-metrics, check-flow-report, check-lifecycle, check-coverage-label, check-completion-and-events, check-completed-status. |
| Code review | Four read-only passes (KPI + delivery; workload + breakdowns; weekly + burnup/CFD; lead/cycle + coverage). Their findings were spot-checked against the code and the fixture. Where the two disagreed, the fixture wins. |
| GitNexus | No symbols changed in this phase. Impact analysis is deferred to the implementation tasks; earlier analysis rated `getCfdStage` and `getStatusGroup` HIGH (see `openlens-p0-03-reporting-contract-draft.md`). |

## 3. Existing business definitions (plan §2) vs current code

| Definition | Current code | Verdict |
|---|---|---|
| Open Tickets = exact `Open` status | `pm-stats.ts:computeProjectOverview` (37) | Holds |
| Deadline = Release Dev Date, else dueDate | `local-time.ts:effectiveDeadline` | Holds |
| Development overdue = Open/Pending/In Progress group with an expired deadline; QC and later excluded | `pm-stats.ts:isOverdue` (card = 20, local day boundary) | Holds for the card. **The delivery panel breaks it** (C1). |
| Development workload = Task/Bug in Open/Pending/In Progress | `workload.ts:computeOpenTaskBugWorkload` (11 items: 4 Task, 7 Bug) | Holds; the same function feeds /workload |
| Completion rate = Done / (Total − Cancelled), N/A when the denominator is 0 | 296 / (409 − 38) = 79.8% → 80 | Holds |
| Team Breakdown Active = In Progress + Review/QC | `pm-stats.ts:STATUS_COLUMN_BY_GROUP` | Holds |
| Remaining = Open + Pending + Active = Total − Done − Cancelled | Row 268: 2 + 2 + 12 = 16 = 73 − 54 − 3 | Holds; not displayed |
| Burnup Completed = CFD Done | 92/92 days equal; total = sum of bands | Holds |
| Done = Developed, Done, Confirmed, Closed (OD-3) | `completion.ts:isCompletedStatus`, `cfd-stages.ts` | Holds |
| `Testing` → QC (owner answer 6) | `cfd-stages.ts` (4 User Stories → QC / Active) | Holds |
| Reporting timezone Asia/Ho_Chi_Minh (owner answer 1) | Range bounds, Trend weeks and card overdue are local | **Partly broken.** The delivery panel uses UTC day boundaries (C1, L5), and cycle-chart dates render in UTC (P8). |

## 4. Metric inventory

Snapshot metrics ignore the date range; event metrics use it. "Drill" means the number opens its ticket list.

| Metric | Population | Basis | Range? | Completion / boundary | Missing data | Drill | Code |
|---|---|---|---|---|---|---|---|
| Team members (20) | Project user memberships, de-duplicated; groups excluded | snapshot | no | — | — | no | `openproject-api.ts` members, `pm-stats.ts` |
| Open tickets (37) | All types, status exactly Open | snapshot | no | — | — | no | `pm-stats.ts:161` |
| Overdue tickets (20) | All types, Open/Pending/In Progress, deadline < local today | snapshot | no | local day | no deadline → not overdue | no | `pm-stats.ts:isOverdue` |
| Completion rate (80%) | All types, Done ÷ (Total − Cancelled) | snapshot | no | OD-3 done group | 0 denominator → "—" | no; no n/d shown | `pm-stats.ts:155-177` |
| Baseline on-time (34/112) | Task/Bug whose first dev-complete (Task Developed/Done; Bug Resolved) is in range, with a known deadline at first In Progress | event | yes | on or before the local deadline day | n=0 → "unavailable" | no (tickets in payload) | `delivery-report.ts` |
| Proxy on-time (14/47) | Same completions without a baseline but with a current deadline; disjoint from baseline | event | yes | as above | as above | no | same |
| No deadline excluded (41) | Same completions with no deadline at all (112 + 47 + 41 = 200) | event | yes | — | — | no | same |
| Slipped / median slip (10 / 4 d) | Completions whose current deadline is later than the original; lower median, calendar days | event | yes | — | null → "-" | no | same |
| Overdue open work (77) | See C1 | snapshot | no | UTC day | — | no | `delivery-report.ts:51` |
| Workload by assignee (11) | Task/Bug, Open/Pending/In Progress, current assignee incl. Unassigned | snapshot | no | — | unmapped → in progress | **yes**, exact | `workload.ts` |
| Status donut (409) | All types, native status label | snapshot | no | — | names missing from the catalog are dropped (L7) | no | `stats.ts:157-170` |
| Type donut (409) | All types, raw type | snapshot | no | — | — | no | `stats.ts:222-232` |
| Team Breakdown | All types, current assignee; Unassigned is an ordinary row (74) | snapshot | no | OD-3 | `isClosed` fallback | **yes**, every cell | `pm-stats.ts`, `member-breakdown-table.tsx` |
| Completed per week (296) | **All types**, current status done; dated by **`updatedAt`** (no history passed) | event | yes | Monday weeks, local | — | no | `stats.ts:computeTrend`, `pm-report.ts:67` |
| Weekly throughput (177) | Task/Bug; start of the final completed run from history, else closedAt/updatedAt | event | yes | **7-day buckets anchored on range start** (a Tuesday here) | fallback count shown (C5) | no | `stats.ts:309-322` |
| Burnup / CFD | Task/Bug daily snapshots, Cancelled/Rejected excluded per day | snapshot series | yes | local day; today is partial | no history → current status on all past days (L3) | no | `flow.ts`, `stats.ts` |
| Lead time (n=177) | Task/Bug completed in range; createdAt → completion; fallback completion allowed | event | yes | final completed run | negatives clamped to 0 (L4) | point dialog | `stats.ts:329-352` |
| Cycle time (n=125, excl. 52) | Same cohort; first exact "In Progress" → final completed run; history only | event | yes | as above | excluded count shown | point dialog | `stats.ts:355-369` |
| History coverage (242/242) | Task/Bug with a history response (including empty lists) | — | — | — | see C6 | — | `pm-report.ts:37-49`, `coverage-label.ts` |

## 5. Findings

### 5.1 Confirmed bugs affecting today's numbers

**C1 — "Overdue open work" counts finished and cancelled tickets (P0).**
- Cause: `delivery-report.ts:51` uses its own list `done, developed, resolved, closed` instead of `isOverdue`/`canBeOverdue`, and a UTC end-of-day boundary.
- Live breakdown of 77:

  | Group | Tickets |
  |---|---|
  | Overdue under the card rule (Task/Bug) | 10 |
  | Confirmed Bugs | 35 |
  | Cancelled (6 Task + 25 Bug) | 31 |
  | In Reviewed Task (QC) | 1 |

- The card's 20 is those 10 Task/Bugs plus 10 User Stories, so the type scope is an intentional difference (I1).
- The member page shows the **team-wide** 77 for every member, because `filterDeliveryReport` (`delivery-report.ts:33`) passes it through unchanged.

**C2 — The baseline cohort uses today's deadline as the "original" one (P0).**
- Cause: `delivery-report.ts:deadlineAt` falls back to the ticket's *current* Release Dev/due date when no deadline event precedes the first In Progress. It never reads the `before` value of a later event.
- Live: of 112 baseline items, 85 have a deadline event before work started, which is correct. **27 had no deadline at start; it was first set after work began.** They are wrongly treated as baseline, which also breaks the approved meaning "deadline in effect at first In Progress".
- Corrected, they move to the proxy cohort: baseline n ≈ 85, proxy n ≈ 74. The on-time verdict changes for at least 4 tickets.
- A related case (a deadline that existed at start and was moved later would get slip 0) occurs 0 times live, but the code path is the same. `daily-exceptions.ts:58` already reads `first.before` correctly.

**C3 — "Completed per week" is dated by `updatedAt` (P1).**
- Cause: `pm-report.ts:67` calls `computeTrend(workPackages, range)` without `history`, so every completion falls back to `closedAt ?? updatedAt`, and `closedAt` is itself `updatedAt` (`openproject-api.ts:215`).
- Live: all 296 done tickets have `updatedAt` inside the range: 61 on 8 Dec, 43 on 18 Dec, 37 on 14 Dec. Throughput, with history and Task/Bug only, totals 177 over the same range.
- This breaks the GLOSSARY "Completion date" definition.

**C4 — Weekly buckets differ between the two weekly charts and Flow Analytics (P1).**
- Trend uses Monday weeks (labels 21 Sept, 28 Sept, …).
- Throughput uses 7-day buckets starting on the range `from` day (22 Sept, a Tuesday), `stats.ts:317`.
- Flow Analytics uses Monday buckets with a `partial` flag.
- So the same week shows different values on /pm and /pm/flow.

**C5 — The "N completion dates estimated" label counts the wrong population (P1).**
- `pm-report.ts:74` counts all types and all time, but the label sits under the Task/Bug, in-range Throughput and Lead-time charts.
- Live value 0, so it is invisible today.

**C6 — History coverage mixes populations (P1).**
- History is fetched for all types, but `loaded`/`total` count Task/Bug only, while `failed`/`empty`/`denied` count all types.
- **Seen live on the second capture:** one User Story's history request failed (106887). The Task/Bug coverage then read `loaded 242/242` with `terminal: "error"`, so the Burnup/CFD state turned to error because of a ticket those charts never use.
- "242/242" means "Task/Bug histories received, including empty ones", not "reconstructed".

### 5.2 Latent defects (correct today on this project, wrong when data is incomplete)

| # | Defect | Where | Live today |
|---|---|---|---|
| L1 | Cycle-time "N without observed start" also counts tickets whose completion is a fallback | `stats.ts:365`, `cycle-time-chart.tsx:152` | 52/52 genuinely skip In Progress (first status Open 40, Done 7, Developed 3, In Reviewed 2) |
| L2 | Lead time silently includes closedAt/updatedAt fallback completions, and individual points are not marked; Quality's lead time uses history only | `completion.ts:27`, `stats.ts:338` | 0 fallbacks |
| L3 | Without history, Burnup/CFD place a ticket's *current* stage on every past day, and current cancellations are removed from all past days | `flow.ts:40-43` | 0 tickets without history |
| L4 | Negative durations are clamped to a valid 0-day sample; the lifecycle path does not clamp | `stats.ts:325` | not observed |
| L5 | Delivery completion window uses UTC `from`/`to` bounds while on-time uses the local day; a malformed Release Dev counts as late | `delivery-report.ts:12,24` | not observed |
| L6 | Unmapped Task/Bug statuses silently become Backlog in CFD but Active/Done in Team Breakdown | `flow.ts:38,43`, `status-groups.ts:48` | only Epic "Ready to Demo" (outside the CFD) |
| L7 | Status donut drops statuses missing from the catalog, so its total can fall below Team Breakdown | `stats.ts:166-169` | 409 = 409 |
| L8 | /workload "Unmapped statuses" treats any catalog name as mapped, so it is nearly always 0 | `workload-report.ts:89-92` | not measured |

### 5.3 Intentional differences (keep; label them)

| # | Difference | Evidence |
|---|---|---|
| I1 | Overdue card covers all types; the delivery panel covers Task/Bug only | after C1, 20 = 10 Task/Bug + 10 User Stories |
| I2 | Completed per week covers all types; Throughput covers Task/Bug | 296 vs 177 (plus C3) |
| I3 | Delivery completion is dev-complete (Bug = Resolved); Throughput/Lead use OD-3 completion (Bug = Confirmed/Closed), per owner answer 2 | delivery 200 = lead 177 + 20 Resolved Bugs + 3 later reopened |
| I4 | Baseline and proxy are disjoint cohorts and must not be combined | 112 + 47 + 41 = 200 |
| I5 | Cycle cohort + exclusions = lead cohort, so 125/177 = 70.6% is a usable-sample rate, not start coverage | 125 + 52 = 177 |
| I6 | Development workload is a narrower subset of Remaining | 11 total; row 268: 4 ≤ 16 |
| I7 | Cards, donuts, Team Breakdown and workload ignore the date range | `pm-report.ts:54-66` |
| I8 | Cycle start is the exact "In Progress" status; Developing/Reopen are not starts | no excluded ticket uses them live |

### 5.4 Presentation issues

| # | Issue | Where |
|---|---|---|
| P1 | "Approximate: creation to close, not time-in-status." shows under **both** lead and cycle charts; wrong for cycle | `cycle-time-chart.tsx:127` |
| P2 | Stale help: CFD says "historical points use each ticket's current status"; Trend mentions a "yearly" grouping that doesn't exist | `cfd-chart.tsx:78`, `trend-chart.tsx:71` |
| P3 | Smoothing invents values between points | Trend `tension: 0.3` (`trend-chart.tsx:33`), CFD `type="monotone"` (`cfd-chart.tsx:134`) |
| P4 | Partial buckets are not marked; the current week (21/22 Dec) shows 0 and today is a partial day in Burnup/CFD | weekly charts, `flow.ts:12` |
| P5 | No percentages or denominators | Completion rate shows no n/d; delivery rates show counts only; donuts show no %, denominator or as-of; type donut says "currently selected" although the range does not apply |
| P6 | Nothing on the cards or delivery panel is drillable, even though the payload already contains the ticket lists | `stat-card.tsx`, `pm-page.tsx` |
| P7 | Team Breakdown has no totals row; Unassigned (74) is an ordinary row and sorts first; help lists only "Resolved, In Reviewed" as QC | `member-breakdown-table.tsx` |
| P8 | Lead/cycle axis, tooltip and dialog dates are in UTC (00:00–07:00 local shows the previous day) | `cycle-time-chart.tsx:32-43` |
| P9 | Workload dialog says "Open tasks/bugs", which clashes with the exact-Open card; leftover `console.log` | `member-tickets-dialog.tsx:22`, `workload-chart.tsx:25` |
| P10 | Delivery help text added on 2026-12-22 over-states baseline purity (see C2) and does not mention lower-median or dropped negative slip | `pm-page.tsx` |
| P11 | GLOSSARY "Completion date: the **first** transition" contradicts the code and GLOSSARY "Cycle time" (final completed run) | `GLOSSARY.md:32` |

### 5.5 Not reproducible / out of scope

- **Red "1 Issue" development indicator:** needs a browser session with diagnostics; not investigated in Phase 0.
- **Subproject inclusion and locked-user membership:** cannot be decided from code; no evidence collected.

## 6. Recommended changes and priorities

| ID | Phase | Change | Files | Expected effect | Decision |
|---|---|---|---|---|---|
| R1 | 1 (P0) | Make "overdue open work" reuse `isOverdue` scoped to Task/Bug with the local day; make the member view per-member; relabel "Development overdue — Tasks & Bugs" | `delivery-report.ts`, `pm-page.tsx`, `member-page.tsx` | 77 → 10 | D1 |
| R2 | 1 (P0) | Reconstruct the deadline at start from the first later event's `before` (reuse the `daily-exceptions` logic); no deadline at start → proxy | `delivery-report.ts` | baseline n ≈ 85, proxy n ≈ 74 | D2 |
| R3 | 1 (P0) | Show % next to counts, N/A at 0; Completion rate tooltip with n/d; card tooltips ("Open status", "Development overdue"); fix P10 | `pm-page.tsx`, `stat-card.tsx` | labels only | — |
| R4 | 2 (P1) | Team Breakdown totals row, Unassigned pinned and styled, Remaining (+ optional Completion %) columns, QC help list; donut %, denominator, as-of; workload title and dialog labels; remove `console.log` | `member-breakdown-table.tsx`, donuts, `workload-chart.tsx`, `member-tickets-dialog.tsx` | labels and derived columns | — |
| R5 | 2 (P1) | Show unmapped statuses explicitly (CFD and status groups); fix /workload `isMappedStatus`; donut "Other/unmapped" slice | `flow.ts`, `status-groups.ts`, `workload-report.ts`, `stats.ts` | none today | D5 (HIGH-risk symbols) |
| R6 | 3 (P1) | Date the Trend by verified completion (pass `history`) and retitle by population | `pm-report.ts`, `stats.ts`, `trend-chart.tsx` | spikes move to real completion weeks | D3 |
| R7 | 3 (P1) | Throughput on Monday local weeks with `partial` flags, reusing the Flow Analytics bucketing | `stats.ts`, `throughput-chart.tsx` | /pm = /pm/flow per week | D4 |
| R8 | 3 (P1) | Remove smoothing; mark partial buckets and today; richer Burnup/CFD tooltips; fix stale help (P2) | chart components | presentation | — |
| R9 | 4 (P1) | Per-metric subtitle (P1); split cycle exclusions (L1); scope the fallback count to Task/Bug in range (C5); compute coverage over Task/Bug only (C6); exclude negative intervals (L4); local-time chart dates (P8); percentiles from the domain layer | `stats.ts`, `pm-report.ts`, `coverage-label.ts`, `cycle-time-chart.tsx` | labels and correctness | D6 |
| R10 | 4 (P1) | Lead-time fallback completions: exclude and count them (L2) | `stats.ts` | none today | D6 |
| R11 | 5 (P2) | GLOSSARY and help-text alignment (P11); smaller UI consistency items | docs, components | — | D7 |

Every change listed under a phase gets a regression fixture in the existing `scripts/check-*.ts` style, mapped to plan §9 items 1–23. In particular, the live-derived cases for C1 (the 77 → 10 breakdown), C2 (a deadline first set after start), C3 (`updatedAt` ≠ completion) and C6 (a failed non-flow history) become deterministic fixtures.

## 7. Decisions needed before implementation

| ID | Question | Recommendation |
|---|---|---|
| D1 | "Overdue open work": keep it as Task/Bug development overdue (same rule as the card), or remove it and point to the card? | Keep and fix (R1). |
| D2 | A ticket with no deadline when work started: baseline or proxy? | Proxy, which follows the approved "deadline in effect at first In Progress". |
| D3 | "Completed per week": keep all types, dated by verified completion and titled "Weekly Completed — All work packages"? Or drop it as a duplicate of Throughput? | Keep, fix dating, retitle. |
| D4 | Approve Monday-start local calendar weeks with partial flags for Throughput (a change from range-anchored buckets)? | Yes. |
| D5 | Unmapped statuses: show them as an explicit "Unmapped" group instead of Backlog / `isClosed` fallback? | Yes, as an explicit bucket with a count. |
| D6 | Lead time with no verified completion: exclude and count, or keep and mark per point? | Exclude and count. |
| D7 | GLOSSARY "Completion date": change "first" to the final uninterrupted completed run? | Yes (matches code and "Cycle time"). |
| D8 | Commit a sanitised live fixture (ticket IDs, dates, aliases; no subjects or names) under `scripts/fixtures/`, or keep fixtures synthetic only? | Synthetic fixtures in the repo; the live capture script kept out of the repo. |

## 8. Phase 1 results (2026-12-22, R1–R3)

| Metric (PoPlay-CMS, 22 Sep–22 Dec) | Before | After |
|---|---|---|
| Development overdue — Tasks & Bugs | 77 | **10** (same 10 IDs as the Overdue card's Task/Bug set) |
| Baseline on-time | 34 / 112 (30%) | **12 / 85 (14%)** |
| Current-deadline proxy | 14 / 47 (30%) | **32 / 74 (43%)** |
| No deadline excluded | 41 | 41 |
| Slipped items / median | 10 / 4 d | 14 / 4 d |
| KPI cards | 37 / 20 / 80% | unchanged |

**Changed files:**
- `core/domain/delivery-report.ts`: R1/R2, plus `deliveryRatePercent` and `formatDeliveryRate`.
- `core/domain/lifecycle.ts`: shared `effectiveDeadlineAt`.
- `core/domain/daily-exceptions.ts`: uses the shared function.
- `core/domain/pm-report.ts`: passes `statuses`.
- UI: `feature/dashboard/components/stat-card.tsx`, `feature/pm/pm-page.tsx`, `feature/pm/members/member-page.tsx`.
- Tests and docs: `scripts/check-delivery-report.ts`, `GLOSSARY.md`.

**Daily Monitor side effect:** the reconstruction moved from `daily-exceptions.ts` returned "no deadline" whenever a field's first change was later than the day, even for "changed from X to Y". This contradicted its own comment. The shared version uses X, so "newly overdue" is now correct for deadlines moved after the day. The existing daily checks still pass.

**Verification:**
- All 22 offline check scripts, `tsc` and `eslint` pass.
- The live re-capture matches the predictions above.
- The UI has not been checked in a browser.

Knowns: `hoh2n3` and `w6lgpp` are done; `hq2d1g` is in review (browser check pending).

## 9. Phase 2 results (2026-12-22, R4–R5)

**R4: Team Breakdown, donuts, workload labels.**
- The Team Breakdown table now has:
  - a drillable **Total** row;
  - **Unassigned** pinned last and shaded;
  - a drillable **Remaining** column (Open + Pending + Active);
  - help text that lists every In Progress, QC and acceptance status from the shared mappings.
- The status and type donuts show the ticket total and the as-of time, and their tooltips show each slice's count and %. The type donut no longer says "currently selected".
- The /pm workload title and its dialog say "Unfinished" instead of "Open", and the leftover `console.log` is gone.
- The `/workload` page still says "Open Task and Bug workload" and "Open tasks and bugs". It holds the owner's uncommitted changes, so it was left alone.

**R5: unmapped statuses (D5).**
- New shared `hasStatusMapping` in `status-groups.ts`.
- **CFD and Burnup:** a Task/Bug in an unmapped status goes into a new "Unmapped status" band instead of Backlog. The band appears only when it is non-empty.
- **/workload:** "Unmapped statuses" now uses the shared mapping instead of catalog membership (L8).
- **Status donut:** statuses missing from the catalog are appended instead of dropped (L7).
- **Team Breakdown (scoped interpretation of D5):** unmapped tickets keep their `isClosed` column placement, so the status columns still add up to Total. A drillable note under the table gives their count and status names.

| Live check (PoPlay-CMS, 22 Sep–22 Dec) | Value |
|---|---|
| Total row = work packages | 409 = 409 (Overdue 20 = card, Done 296, Remaining 75) |
| Unassigned row last | yes |
| Unmapped tickets / CFD Unmapped band / /workload unmapped | 0 / 0 / 0 (as predicted: no effect today) |
| Burnup total = sum of CFD bands | every day |
| Status donut total | 409 |

**Tests and checks:**
- New `scripts/check-refinement-phase2.ts`, and Unmapped assertions in `scripts/check-cfd-stage-mapping.ts`.
- All 23 offline checks, `tsc` and `eslint` pass.
- The UI has not been checked in a browser.

## 10. Phase 3 results (2026-12-22, R6–R8)

**R6: Trend (C3, D3).**
- `computeTrend` takes optional `history`/`now`, and `pm-report` passes the history.
- Completions are dated by the start of the final completed run. Without history they fall back to closedAt/updatedAt; the single-user dashboard has no history, so it behaves as before.
- Titles are now "Completed per {week|month|quarter} — all work packages", and edge or in-progress buckets are flagged `partial`.

**R7: Throughput (C4, D4).**
- New `core/domain/week-buckets.ts` provides Monday-start Asia/Ho_Chi_Minh weeks clipped to the range, with `partial` flags.
- `computeFlowReport` is CRITICAL-risk, so it was left untouched. A regression check locks the two charts to the same week starts and partial flags instead.

**R8: Presentation (P2–P4).**
- No smoothing: Trend `tension` is 0 and the CFD uses linear areas.
- Partial periods are marked: hollow points and dashed segments on Trend, lighter bars on Throughput, each with a note.
- Tooltips:
  - Burnup shows the remaining count and the % of scope completed.
  - CFD shows the total.
  - Both mark today as "so far".
- The stale CFD "current status" and Trend "yearly" help text was rewritten.

| Live check (PoPlay-CMS, 22 Sep–22 Dec) | Before | After |
|---|---|---|
| Trend, weeks of 7 Dec / 14 Dec | 102 / 105 | 21 / 65 (completions spread over their real weeks from 19 Oct) |
| Trend total | 296 | 296 |
| Throughput weeks | 7-day buckets from Tue 22 Sep | Monday weeks, 14 buckets, first and current partial |
| Throughput = Flow Analytics outflow, per week | not comparable | 14 / 14 weeks equal (total 177) |

**Tests and checks:**
- New `scripts/check-refinement-phase3.ts`.
- All 24 offline checks, `tsc` and `eslint` pass.
- The UI has not been checked in a browser.

## 11. Phase 4 results (2026-12-22, R9–R10)

**R9: Cycle time (L1, L4, C5, C6).**
- `computeLifecycleCycleTime` keeps `excludedCount` as the total and adds `exclusions`: no observed In Progress start, estimated completion, or negative duration.
- The chart note now names each reason instead of one "approximate" line.
- The "estimated completion date" count is limited to Task/Bug completed in the range (`countEstimatedCompletions`).
- History coverage for the flow charts counts Task/Bug only (`HistoryCoverage.taskBug`). A failed User Story history no longer marks those charts as failed. Older callers without `taskBug` fall back to the all-type counts.
- Dates in the chart use Asia/Ho_Chi_Minh.

**R10: Lead time (D6).**
- New `computeLeadTime` measures creation → verified completion for Task/Bug.
- It excludes estimated completions and negative durations, and counts both.
- The percentile rule is shared (`core/domain/percentile.ts`, nearest rank) by the PM and member pages.

| Live check (PoPlay-CMS, 22 Sep–22 Dec) | Result |
|---|---|
| Lead time, n | 177 (unchanged), 0 excluded |
| Cycle time, n / excluded | 125 / 52, all 52 "no observed In Progress start" |
| Estimated completions (Task/Bug, in range) | 0 |
| Task/Bug history coverage | 242 / 242, terminal "complete" |

**Tests and checks:**
- New `scripts/check-refinement-phase4.ts`.
- All offline checks, `tsc` and `eslint` pass.
- The UI has not been checked in a browser.

## 12. Phase 5 results (2026-12-22, R11)

**GLOSSARY (P11, D7).**
- **Completion date** is now the start of the final uninterrupted completed run, which matches `resolveCompletionDate` and **Cycle time**.
- New entry **Development completion (delivery)**: the first in-range event into Developed or Done (Task) or Resolved (Bug), used only by Team delivery reliability.
- **Lead time**, **Cycle time**, **History coverage** and **Outflow / throughput** now state the Phase 3–4 rules: what is excluded, the exact In Progress start, nearest-rank percentiles, Task/Bug-only coverage, and Monday local weeks.

**Help text.**
- Trend and Throughput say "final unbroken run of completed statuses" instead of "last entered a completed status".
- The Trend fallback names the closed date before the last update.
- Burnup's "Completed" is defined as a per-day count that drops when a ticket is reopened.

**UI consistency.**
- The P50/P85/n line now shows under the lead-time chart as well as the cycle-time chart.

**Not changed:**
- P6 (drill-down from cards) would be new functionality.
- Delivery's completion window used UTC day bounds (`delivery-report.ts`, `completion`). The owner approved fixing it after Phase 5: it now uses `isWithinDateRange` (local days). A regression case was added to `check-delivery-report.ts`. Live 22 Sep–22 Dec is unchanged: 200 items, baseline 12/85, proxy 32/74, the same ticket IDs.

**Tests and checks:**
- New `scripts/check-refinement-phase5.ts` locks the GLOSSARY wording to `resolveCompletionDate`.
- All offline checks, `tsc` and `eslint` pass.
- The UI has not been checked in a browser.

## 13. Limitations

- Single project (PoPlay-CMS) and a single capture date. History is fetched as of today, so a later capture can differ.
- Counts are scoped to what the read-only token can see; a 404 means not visible.
- The second capture differs from the first only by one failed User Story history request (a transient network failure).
- C2's corrected cohort sizes (≈85 / ≈74) are reconstructed from exported events; the exact values come from the fixed code.
- The UI was not inspected in a browser for this audit.
