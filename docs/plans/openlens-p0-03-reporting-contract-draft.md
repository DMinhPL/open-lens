# OpenLens P0-03 — Reporting & Milestone Contract (approved 2026-12-17; see Owner answers at the end)

**Status:** Proposed decision records for owner review. Nothing below is accepted by registering this document. Lead/owner must approve each PC-n explicitly against task `OL-F86HS2` acceptance criteria.
**Baseline:** repo HEAD `2d81666e821f45bd083671ef05f823fb41858519`; live evidence from Knowns task `OL-6E8NSH` (P0-02) passes 2–4, full populations (238 Task/Bug + 162 User story = 400/404 WPs), and `docs/plans/openlens-phase-0-assessment.md`.
**Note:** isClosed values for In Progress, Pending, Resolved and In Reviewed come from `/api/v3/statuses` in live audit pass 3 (all `false`).

## Status ID reference (from live evidence, pass 3/4 of OL-6E8NSH)

| Status | ID | isClosed | Confirmed live? |
|---|---|---|---|
| Open | 1 | false | confirmed |
| Confirmed | 4 | false | confirmed |
| In Progress | 7 | false | confirmed (name/usage) |
| Developed | 8 | false | confirmed |
| Testing | 9 | false | confirmed (User Story only, 4 live instances) |
| Reopen | 11 | false | confirmed |
| Done | 12 | true (closed) | confirmed |
| Pending | 13 | false | confirmed (name/usage) |
| Cancelled | 14 | true (closed) | confirmed |
| Resolved | 15 | false | confirmed (name/usage, Bug QC entry) |
| In Reviewed | 16 | false | confirmed (name/usage, Task QC) |
| New, On hold, Developing, In Review, Need to Review, Reviewed, Closed, Rejected | **unknown** | unknown | **not observed live** — these appear only in `core/domain/cfd-stages.ts` source code, never as live IDs in the 400/404-WP sample. Evidence level: hypothesis (code says they exist as mappable names; no live instance confirms an ID or current population). |

This gap is explicit per D3 (never fabricate). Any contract item below that depends on one of the unconfirmed statuses is marked accordingly.

---

## PC-1 — Milestones per work type

**Decision text:** Define, per type, the status (by live-confirmed ID where available) that marks each milestone. "Never entered QC" is the dominant Task path and must be modeled explicitly, not as an error.

| Type | Work started | Dev handoff (dev complete) | QC entry | QC pass | QC fail/return | Final completion | Cancellation | Reopen |
|---|---|---|---|---|---|---|---|---|
| Task | In Progress (7) | **C4: the Release Dev Date event — the date the developer finishes their own work. Operationally, first reaching a dev-complete status (Developed 8, or Done 12 for the ~56% of Tasks that skip QC entirely — see AC2 pass-3 evidence: Open→In Progress→Developed 37, Open→In Progress→Done 25, no QC step).** | In Reviewed (16) — **only when it occurs; most Tasks never reach it** (confirmed n≈25 of ~146 QC-bearing sequences; most Tasks skip QC per pass-3 path counts) | No distinct "QC pass" status observed for Task — Developed/Done following In Reviewed is read as pass | No distinct "QC fail" status for Task; a backward move off In Reviewed (e.g. In Reviewed→In Progress, In Reviewed→Pending, Developed→In Progress) is the observed fail/return signal (see PC-2) | **OD-3: Confirmed and Closed count as Completed, alongside Developed/Done. For Task, Done (12) is the observed completion status; Confirmed (4) was not observed live on Task — it is a Bug-only status in this sample.** | Cancelled (14) | Reopen (11) — observed 0 historical uses in the Task/Bug full-population sample |
| Bug | In Progress (7) | Resolved (15) is the QC-entry status, so a Bug's "dev handoff" is itself the move into Resolved; **C4 still applies — Release Dev Date marks dev-complete, independent of this status move** | Resolved (15) | Confirmed (4) following Resolved | Reopen (11) following Resolved (confirmed on 4 Bugs: 109427, 109450, 109483, 109546, always Resolved→Reopen→In Progress) | **OD-3: Confirmed (4) and Closed count as Completed.** Also Done (12) where a Bug reaches it directly (Open→In Progress→Done 25 path observed is actually Task-dominant; Bug completion is predominantly via Confirmed per pass-3: Open→In Progress→Resolved→Confirmed 15, Open→Resolved→Confirmed 9, etc.) | Cancelled (14) — 22 of 88 Bugs go Open→Cancelled directly | Reopen (11), 4 confirmed instances |
| User Story | In Progress (confirmed present) | **C4 applies identically: Release Dev Date = dev-complete date, independent of QC status.** | In Reviewed / Reviewed / Need to Review — **US does enter CFD qc statuses on 14/162 (8.6%), correcting an earlier pass-3 hypothesis that they never do.** The 10 specialized `USER_STORY_GROUP_BY_STATUS` statuses occur 0/162 (confirmed, unused on this project). | Not separately observed; same caveat as Task — no distinct "pass" status, a dev-complete status reached after QC entry is read as pass | Backward move (13 confirmed on 12 US) | **OD-3 applies.** Done (59 current), Developed (58 current) observed as completion-adjacent; exact finality per status needs the same Confirmed/Done treatment as Task/Bug since US shares CFD stage mapping. | Cancelled (6 current) | Reopen used once (WP 110498) |
| **All types — unmapped status `Testing` (id 9)** | — | — | — | — | — | — | — | **NEW RISK, needs owner decision**: `Testing` (isClosed false, 4 live US) is in neither `CFD_STAGES` nor `USER_STORY_GROUP_BY_STATUS`. `getStatusGroup` sends it to `inProgress` via the `isClosed` fallback (`core/domain/status-groups.ts:48-49`); `getCfdStage` returns `undefined` for it, which `flow.ts:flowStageOn` then treats as `"backlog"` (line 36: `stage === undefined ? "backlog" : stage`). **This is a live, current-state mismatch between Team-breakdown (shows it as in-progress/active) and CFD (shows it as Backlog) for the same 4 tickets today** — not hypothetical. |

**Change vs. legacy:** This is a new, explicit milestone table; legacy code has no "milestone" concept, only status/CFD-stage/status-group buckets. No code changes are proposed here — this is the *meaning* layer that later implementation (OL-9QARP9, P0-04+) should encode. The only currently-live code behavior this touches without any contract decision yet is the `Testing` (id 9) unmapped-status mismatch above, which exists in code today regardless of this document.

**GitNexus impact (symbols whose behavior this milestone table implies changing later, not changed now):**
- `getCfdStage` (`core/domain/cfd-stages.ts`) — upstream impact: **HIGH risk**, impactedCount 12, direct callers 2 (`flow.ts:flowStageOn`, `status-groups.ts:getStatusGroup`), processes affected: `workload` (6 flows), `buildReport` (6 flows), `check-workload.ts:main` (6 flows), `computeProjectManagerReport` (1 flow).
- `getStatusGroup` (`core/domain/status-groups.ts`) — upstream impact: **HIGH risk**, impactedCount 11, direct callers 3, same 4 processes affected (workload, buildReport, main, computeProjectManagerReport), total_hits up to 17.
- `CFD_STAGES` (`core/domain/cfd-stages.ts`) — GitNexus `impact` reports **impactedCount 0 / risk LOW**, but this contradicts direct evidence: `flow.ts` imports and iterates `CFD_STAGES` directly (`core/domain/flow.ts:1,48`), and `getCfdStage`'s own lookup table (`CFD_STAGE_BY_STATUS`) is derived from it. **Treat this specific impact result as UNKNOWN/unresolved, not as low-risk** — it is a plain-object/const data-structure reference the graph's callgraph traversal does not follow (the CLAUDE.md caveat on `ACCESSES`/dynamic reference resolution applies). The real risk for any change to the `Testing`-status mapping or the CFD stage list should be read as at least as high as `getCfdStage`'s (HIGH).

**Unknown / what stays open:** No ticket-level "final acceptance" status is evidenced beyond the type-specific completion statuses above (per the mission's instruction not to invent one). Whether Confirmed is ever observed on Task (only Bug, in this sample) needs re-checking against a wider project sample before treating "Task never reaches Confirmed" as a cross-project fact — current evidence is PoPlay-CMS only.

---

## PC-2 — Rework definition

**Decision text:** Rework = a backward movement in CFD stage order (Backlog < Pending < In Progress < QC < Done, per `core/domain/cfd-stages.ts:CFD_STAGES` array order), **excluding the `Developed → In Reviewed` transition** (C5: this is a deliberate QC re-check step, not rework).

- **Count by distinct tickets AND by events, separately** (the plan's `3. Metric contracts` §3 "Completion" clause requires distinguishing event vs. snapshot metrics; a ticket reworked 3 times must count once in a distinct-item rework rate and three times in an event-frequency count — mirrors Phase 4's own acceptance criterion "a ticket returned twice counts once in distinct-item rework rate and twice in event frequency").
- **Live evidence on backward moves (full population, 400/404 WPs):** 18 backward CFD-stage moves on 14 Task/Bug WPs (pass 3); 13 US backward moves on 12 US (pass 4) — 31 total backward-stage events on 26 distinct WPs. Of the 18 Task/Bug moves, 13 use ordinary statuses, not the `Reopen` status name: Developed→In Reviewed ×5 (Task; **these 5 are explicitly excluded from rework per C5**), In Progress→Open ×5, In Reviewed→In Progress, In Reviewed→Pending, Developed→Pending, Developed→In Progress. The named `Reopen` status (id 11) was used only 4 times on Bugs and once on a User Story — **detecting rework by the `Reopen` status name alone would miss roughly 25 of 31 observed backward-stage events (≈81%)**. This is confirmed, not a projection.
- **After C5 exclusion:** of the 5 Developed→In Reviewed Task moves, all are excluded. Net rework-eligible backward moves: Task/Bug 13 (18 minus 5 C5-excluded), User Story 13 (C5 only names Developed→In Reviewed; need owner confirmation whether an equivalent US transition, if any exists in the 14/162 QC-entering US, should also be excluded — **not yet evidenced whether any US backward move is the same "deliberate re-check" pattern**, flagged as open question).
- **Interaction with "Returned/reopened today" (plan Phase 1):** that metric is event-based (distinct tickets with a verified return/reopen event that day); this rework definition is the superset detection rule it should draw from — the plan's Phase 1 table asks for "Returned/reopened" but, per this evidence, restricting detection to the literal `Reopen` status (as `countStuckTickets`-style literal matching would) materially undercounts. **Recommend**: Phase 1's "Returned/reopened" implementation consume the same backward-CFD-stage detector as this PC-2, not a separate `Reopen`-name check.
- **Post-release bugs are NOT rework on the original ticket (C4):** a bug found after a developer's Release Dev Date is filed as a new Bug ticket. That new ticket's own lifecycle (Open→...→Confirmed/Done) is ordinary throughput, not a backward move on the original ticket, and must not be joined to the original ticket's rework count. No code currently does this join (confirmed by reading `stats.ts`/`pm-stats.ts`: nothing correlates one WP's completion with another WP's creation), so this is a constraint on *future* implementation, not a current-code finding.

**Change vs. legacy:** No current code computes "rework" at all — `countStuckTickets` is a separate, unrelated legacy metric (inactivity proxy, not rework). This is a wholly new definition; no legacy behavior is being overridden.

**GitNexus impact:** The backward-move detector would need the CFD stage *order*, which today exists only as array position in `CFD_STAGES` (`core/domain/cfd-stages.ts:3-46`) — there is no explicit numeric rank exported. Any new function reading stage order should import `CFD_STAGES` (treat its current impact-tool "0 impact" reading as unresolved per PC-1's note) and should NOT reimplement a second stage-order list. `getCfdStage` impact (HIGH, 12 impacted, direct callers `flow.ts`/`status-groups.ts`) applies to any change to the underlying per-status mapping this rework detector would depend on, but a new, additive rework-detection function reading that same mapping read-only carries lower risk than modifying `getCfdStage` itself — this distinction is evidence-level `hypothesis` (the exact new function doesn't exist yet to run `impact` against).

**Unknown:** Whether a User-Story-specific C5-equivalent exclusion exists (see above). Whether "distinct tickets" for the rate denominator should include tickets with zero observed backward moves that have insufficient observation window (immature cohort) — Phase 4's own text calls this out generally; P0-03 should flag it forward rather than resolve it, since Phase 4 is out of Phase-0 scope.

---

## PC-3 — Release Dev / deadline contract

**Decision text:**
- `effectiveDeadline(wp) = wp.customField25?.trim() || wp.dueDate || null` — **current code, confirmed match to plan**, `core/domain/pm-stats.ts:42-44` (private `effectiveDeadline`), duplicated conceptually in `core/domain/workload.ts` (via `toMemberTicketRef`, re-exported from pm-stats) and in `core/domain/work-package-filters.ts:getReleaseDevUrgency` (reads `customField25` directly, no dueDate fallback — **this is an existing inconsistency**: `getReleaseDevUrgency` does NOT fall back to `dueDate` the way `effectiveDeadline`/`pm-stats.ts` does; it only reads `wp.customField25` literally. This means the Release Dev *warning highlight* on the Tickets page does not benefit from the dueDate fallback that the Overdue KPI and Team-breakdown deadline column do.). **Flagging this as a pre-existing divergence, not something this contract invents** — evidence level: confirmed (code reading).
- **Live population context for the fallback's importance:** customField25 set on only 9–12% of Task/Bug/User-Story tickets; dueDate set on 63% (Task), 97% (Bug), 81% (User Story). **The dueDate fallback is therefore the dominant path in practice today, not an edge case** — confirmed, full population (404 WPs).
- **Proposal: preserve the fallback unchanged** (per D2/D6 — preserve existing definitions unless explicitly approved otherwise). No evidence was gathered this pass that argues for removing it; removing it would make the "deadline" field blank on 88–91% of tickets of each type.
- **"On-time dev completion" meaning, given C4:** C4 fixes Release Dev Date as "developer completes their own work," never QC/acceptance. The natural reading is: **a ticket is on-time if it first reaches a dev-complete status (per PC-1's type-specific milestone — e.g. Developed/Done for Task, Resolved for Bug's dev-handoff view, or the type's analogous dev-complete status) on or before `effectiveDeadline`.** This is a **proposed default, not yet owner-approved** — flag for owner (see Open Questions). The alternative reading — "on-time" judged against the *final* completion status (OD-3's Done/Confirmed/Closed) rather than dev-handoff — would conflate dev timeliness with QC timeliness, which directly contradicts C4's explicit intent ("Release Dev measures dev completion, never QC/acceptance"). **Recommended default: dev-handoff-status reading**, because it is the only one consistent with C4 as written.

**Change vs. legacy:** No code change — `effectiveDeadline`/`getReleaseDevUrgency` stay as-is. This PC only resolves the *meaning* of "on time," which no current code computes at all (no on-time/late metric exists yet in `core/domain/`).

**GitNexus impact:** None today — this is a new metric, not a modification. If/when implemented, it reads `effectiveDeadline` (currently private to `pm-stats.ts`; AC5 of the assessment already recommends exporting/sharing it before Phase 1 adds more deadline-dependent views) and whichever dev-complete status function PC-1 settles on.

**Unknown:** Whether the `getReleaseDevUrgency` vs. `effectiveDeadline` dueDate-fallback inconsistency should be fixed (out of scope for this contract per D2 — "preserve... unless a concrete change is explicitly approved"; flagged as a candidate follow-up, not decided here).

---

## PC-4 — Time contract

**Decision text:**
- **Reporting timezone: proposed Asia/Ho_Chi_Minh.** **The owner has NOT confirmed this** — it is carried over from the plan's own proposal (`OpenLens_Performance_Improvement_Plan.md` §3: "configure project reporting timezone (proposed default Asia/Ho_Chi_Minh if confirmed)"). **Status: pending owner decision**, not approved by anything in this contract.
- **Current code is all-UTC, confirmed:** `core/domain/flow.ts` (`addDays`/`daysInRange` use `setUTCDate`/`getUTCHours(0,0,0,0)`), `core/domain/stats.ts` (`startOfWeek`/`startOfMonth`/`startOfQuarter` all UTC), `core/domain/work-package-filters.ts:getDeadlineUrgency` (`Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())` — note: this line mixes UTC epoch construction with **local** getter calls `getFullYear()/getMonth()/getDate()` on `now`, not `getUTCFullYear()` etc. — **this is a latent timezone-dependent inconsistency in existing code**, confirmed by direct read, line 28 of `work-package-filters.ts`). If the process running this code is ever deployed in a non-UTC timezone, `getDeadlineUrgency`'s "today" boundary would silently shift relative to every other UTC-based day boundary in the app. Confirmed as existing behavior; not introduced by this contract.
- **API timestamp semantics (confirmed, live):** `createdAt`/`updatedAt` on work packages and `at`/`createdAt` on activities are ISO-8601 UTC (`Z` suffix). Activity free-text dates (e.g. "Release Dev set to 16 Oct 2026", "Finish date") use `DD Mon YYYY` with no timezone marker — **confirmed, 33+229 occurrences across the full population**.
- **Half-open day/week intervals:** proposal per plan §3 (`[start, end)`), consistent with the existing `closedInRange`/`computeTrend` bucket logic in `stats.ts` (`completedAt >= start && completedAt < end`) — **this is already the code's convention**, confirmed, so this is "preserve," not "introduce."
- **As-of semantics:** current views use `new Date()` at call time (confirmed, e.g. `computeDashboardStats`, `countStuckTickets`); no historical "as of a past date" reconstruction exists anywhere in `core/domain/` today except `flow.ts`'s already-approved Burnup/CFD daily-snapshot mechanism (`flowStageOn` against the empty-history fallback, per the assessment's AC4 finding that status history is never actually wired in any live path today).

**Change vs. legacy:** No code changes proposed. This PC documents current UTC behavior as the baseline and flags the timezone question as unresolved per D6 (timezone requires explicit owner approval).

**GitNexus impact:** Changing the timezone basis would touch every date-boundary function enumerated above (`stats.ts` trend/completion functions, `flow.ts` day-range builder, `work-package-filters.ts:getDeadlineUrgency`). Not separately re-run via `impact` this pass since no change is proposed — the above is a direct-read inventory of call sites, evidence level confirmed.

**Unknown / pending:** Timezone confirmation (owner must state Asia/Ho_Chi_Minh or otherwise, or explicitly approve staying UTC). The `getDeadlineUrgency` local-getter-on-UTC-epoch inconsistency is a pre-existing code finding, not something this contract is asked to fix — flagged forward as a follow-up, same posture as the assessment's own treatment of `countStuckTickets`'s case-sensitivity bug.

---

## PC-5 — Unknown / coverage policy

**Decision text:**
- **Missing history:** per D3 and plan §3 ("Missing data"), any metric requiring status-history that is unavailable must report `null`/"unavailable," never a fabricated transition or a silently-substituted current-status heuristic presented as historical fact. **Current code already does this for one case** (`flow.ts:flowStageOn` returns stage `"unknown"` for a Done ticket whose completion-day placement can't be determined from current status + `closedAt`/`updatedAt` alone — confirmed, this is the existing "Unknown" CFD band). It does **not** yet do this generally: per the assessment's AC4, status-history is never actually populated in any live caller today (`history: StatusHistoryById = new Map()` default is never overridden at any of the three `computeProjectManagerReport` call sites or the two dashboard chart calls) — so today's "Unknown" band fires only off the narrower current-status-plus-timestamp heuristic, not off genuinely absent history records. This is a confirmed, already-known gap (owned by Knowns task `3kltwb`/P0-06-07), not new to this contract.
- **Unmapped statuses must be flagged, not silently defaulted.** Current code's default-handling differs between the two code paths that matter here, confirmed by direct read:
  - `getCfdStage` (cfd-stages.ts) has **no fallback band for an unrecognized Task/Bug status name** — `CFD_STAGE_BY_STATUS[status]` simply returns `undefined`, and the only consumer (`flow.ts:flowStageOn` line 36) maps `undefined` to `"backlog"`, silently. **This contradicts the Project Overview's own documented rule** ("Statuses not in any list fall back to Backlog" — `docs/PROJECT_OVERVIEW.md` §5.2) only in the sense that it is silent, not flagged; it matches the stated rule's *behavior*, just not a "flag it" policy.
  - `getStatusGroup` (status-groups.ts) **does** have an explicit `isClosed` fallback (confirmed match to docs), but it is likewise silent — no signal distinguishes "fell back because this status is genuinely unmapped" from "matched one of the explicit lists."
  - **Proposed (new) policy, not yet implemented**: any metric or report surfacing a CFD stage or status group for a ticket whose status hit a fallback path should carry a coverage flag (e.g. `"mappingSource": "explicit" | "isClosedFallback" | "unmapped-backlog-default"`), so that future dashboards can distinguish "this ticket is really Backlog" from "this status name isn't recognized yet" — directly motivated by the live, current `Testing` (id 9) mismatch documented in PC-1.
- **Observed-zero vs. unavailable:** per plan §3, a zero must mean a verified zero population, not a failed/partial fetch reported as zero. Confirmed existing good practice: `computeProjectOverview`'s `completionRate` already returns `null` (not `0`) when `eligibleCount === 0` (`core/domain/pm-stats.ts:179`) — this pattern should be the template for any new rate metric under PC-2/Phase 4, not a new invention.
- **Partial loads:** the app's existing SSE progressive-loading infrastructure (`core/streaming/*`, `docs/progressive-paginated-stream.md`) already supports partial-result delivery with a progress indicator; any future report reader must preserve the distinction between "not yet loaded" and "loaded, zero result," per the existing pattern noted in `scripts/check-workload.ts`'s "status-list-not-yet-loaded fallback" check (AC1 of the assessment, passing).

**Change vs. legacy:** The flagging mechanism (coverage/`mappingSource` tagging) is new and not implemented anywhere today — proposed for later implementation, not a code change here. Everything else in this PC is a direct-read inventory of existing (confirmed) behavior.

**GitNexus impact:** A future `mappingSource` tag would need to be threaded through `getCfdStage` (HIGH risk, 12 impacted, direct callers `flow.ts`, `status-groups.ts`) and `getStatusGroup` (HIGH risk, 11 impacted, direct callers include `pm-stats.ts:statusGroupOf`, `workload.ts:isOpenDevelopmentWork`, processes `workload`/`buildReport`/`check-workload.ts:main`/`computeProjectManagerReport`). Any change to either function's return shape is a breaking-signature change for every one of those call sites — this is a confirmed, structural reason to treat this as a Phase-0-successor implementation task with its own impact re-run immediately before coding, not something to fold into this contract's approval.

**Unknown:** Whether "unmapped-status" coverage flagging should surface to end users (a UI concern, out of scope for P0-03) or only to the metrics layer/logs. Left to a later phase per the mission's instruction not to design the solution.

---

## PC-6 — Population/scope & role policy

**Decision text:**
- **Types in scope:** Task, Bug, User Story are the three types with full live-population coverage (400 of 404 WPs this instance). The remaining 4 WPs are "other types" (unidentified in the audit, 404 total minus 238 Task/Bug minus 162 User Story = 4) — **evidence level: confirmed count, unknown type identity** (not sampled). Any metric with a "Task/Bug only" scope (e.g. CFD/Burnup, per `flow.ts:computeFlowSnapshots` line 45 `wp.type === "Task" || wp.type === "Bug"`, confirmed) should state so explicitly; metrics that are "all types" (Team breakdown, status groups) should state that too. This matches current code's existing, type-scoped design — **no change proposed.**
- **Hierarchy/parent-child rule:** **Not evidenced this pass** — no parent/child relationship data was sampled in OL-6E8NSH's live audit, and no current code in the read domain files performs parent/child rollup (confirmed by absence: none of `stats.ts`/`pm-stats.ts`/`workload.ts`/`flow.ts` reference a parent or child field). Per the plan's own instruction ("Never sum parents and children as equivalent effort without a declared rule. Use leaf work items for effort rollups where appropriate"), this PC **defers** the hierarchy rule entirely — it is unknown, not assumed-absent-therefore-safe. Flagged as an open question requiring either live sampling or an explicit "no hierarchy rollup in Phase 0 scope" owner statement.
- **Actor vs. current assignee vs. assignee-at-event:** Reassignment shapes confirmed live (Task/Bug pass-2 "likely," corrected and confirmed in pass-4 for User Story): `"Assignee set to"` (initial assignment), `"Assignee changed from X to Y"` (confirmed common on US: 93/49 WPs), `"Assignee deleted (...)"` (unassignment). **No raw "A→B" single-line event was observed for Task/Bug** (only set/delete pairs, pass-2 "likely" — not reconfirmed at full-population scale for Task/Bug the way US was in pass 4). Current code (`pm-stats.ts`, `workload.ts`) only ever reads **current** assignee (`wp.assignee`) — there is no "assignee at event time" concept anywhere in the current domain layer, confirmed by direct read. Any Phase 1+ "actor differs from assignee" requirement (plan §Phase 1 acceptance) is therefore new work, not a change to existing behavior.
- **404 = not visible, never "deleted":** per D3 and the live-confirmed fact that OpenProject's API cannot distinguish a deleted WP from one the token can't see (AC2 of the assessment, confirmed as "API design," not sample-specific). This PC adopts that as policy: no metric may report a ticket as "deleted" based on a 404; it must report "not visible to current credentials" or be silently excluded with a coverage note, never asserted as deleted.
- **Permission policy (D6, deferred probe):** the owner explicitly deferred the independent permission/visibility probe to this document (P0-03/D6) rather than requiring it to close P0-02. **No permission probe was run in support of drafting this contract** (out of scope for a research_only BA dispatch with no live API access this pass). Proposed interim policy: treat permission gaps as **unknown coverage**, not zero and not "all visible" — i.e., the app's own project-scoped, pageSize-200 fetch total is accepted as the authorized population *by construction* (matches live evidence: "the app's filter... returns the same total, by construction only. No independent permission probe" — confirmed), and any count derived from it should be labeled as scoped to "work this token can see," not "the project's total work." **This interim policy itself still needs explicit owner sign-off** — it is a BA proposal, not a closed decision.

**Change vs. legacy:** No code changes. Current code already only uses current assignee and already derives population from the single authorized fetch; this PC documents those facts as policy rather than changing them.

**GitNexus impact:** Not applicable — no symbol change proposed in this PC.

**Unknown:** Hierarchy/parent-child rule (fully unresolved, no evidence either way). Whether a true A→B reassignment line exists for Task/Bug at scale (only "likely," not "confirmed," per the evidence table) — a full-population Task/Bug reassignment re-scan, parallel to what pass-4 did for User Story, would resolve this and is recommended as a cheap follow-up to OL-6E8NSH-adjacent work, though that task is already closed.

---

## PC-7 — Implementation consequences list

Decisions above that require future code changes, mapped to existing/likely Knowns tasks, with GitNexus risk already measured where a concrete symbol exists today:

| Approved decision (once owner signs off) | Code consequence | Target symbol(s) | GitNexus impact (upstream, this pass) | Likely owning task |
|---|---|---|---|---|
| OD-3: Confirmed + Closed count as Completed | `isWorkPackageCompleted` must recognize `Confirmed`/`Closed`, not only `Done`/`Developed` | `core/domain/stats.ts:isWorkPackageCompleted` | **CRITICAL risk**, impactedCount 17, direct callers 3 (`closedInRange`, `computeTypeThroughput`, `computeCycleTime` — all in `stats.ts`), 8 processes affected incl. `buildReport` (pm-report-stream route), `check-workload.ts:main`, `pm-report` route GET, `stats` route GET, dashboard's `completedThisWeek/Month/Quarter`, `computeProjectManagerReport`. **This is the highest-risk single change implied by this whole contract** — every dashboard "completed" card, trend chart and cycle-time chart depends on it transitively. | `OL-9QARP9` (already tracked, not yet started) |
| C1: Testing (id 9) → QC stage, for the statuses that are genuinely unmapped today | Add `Testing` to `CFD_STAGES.qc.statuses` (or a type-appropriate equivalent) and/or `USER_STORY_GROUP_BY_STATUS` | `core/domain/cfd-stages.ts:CFD_STAGES`, `core/domain/status-groups.ts:USER_STORY_GROUP_BY_STATUS` | `getCfdStage` **HIGH**, impactedCount 12 (direct: `flow.ts`, `status-groups.ts`); `getStatusGroup` **HIGH**, impactedCount 11 (direct: 3 callers incl. `pm-stats.ts`, `workload.ts`). `CFD_STAGES` const itself reports impactedCount 0 in the graph — **treat as unresolved per PC-1's caveat**, not as evidence the change is safe. | New task implied by C1 (not yet filed per task notes: "Business-rule change approved; implementation is separate and needs impact analysis plus fixtures") |
| C5: Developed→In Reviewed excluded from rework | New rework-detection function must special-case this transition | (new function, not yet written) | Not applicable — symbol doesn't exist yet | Would be scoped under whatever task implements PC-2 (rework), not yet filed |
| PC-2 rework definition generally | New backward-CFD-stage-move detector, reusable by Phase 1 "Returned/reopened" and Phase 4 rework metrics | (new function, reads `CFD_STAGES` order) | Depends on `CFD_STAGES`/`getCfdStage` read access — same HIGH-risk dependency as above for any shared-mapping change, though the new function itself, being additive, carries lower risk than modifying the mapping | Phase 1/Phase 4 scope, out of Phase 0 per the plan's own sequencing — flagged here only as a dependency |
| PC-5 `mappingSource` coverage flag | Thread an extra return field through `getCfdStage`/`getStatusGroup` | `core/domain/cfd-stages.ts:getCfdStage`, `core/domain/status-groups.ts:getStatusGroup` | Same HIGH-risk pair as above — a signature change here is the single highest-leverage, most structurally risky item in this whole list after `isWorkPackageCompleted`, since both functions sit at the center of Domain module fan-in (10/12 and 10/11 hits respectively) | Not yet filed; recommend bundling with whatever task implements C1's `Testing` mapping fix, since both touch the same two functions |
| `effectiveDeadline` export (AC5 of the assessment, not this contract's own finding but directly relevant to PC-3) | Make `effectiveDeadline` shared rather than private to `pm-stats.ts`, and reconcile with `getReleaseDevUrgency`'s missing dueDate fallback (PC-3) | `core/domain/pm-stats.ts:effectiveDeadline`, `core/domain/work-package-filters.ts:getReleaseDevUrgency` | Not run this pass (function is currently a non-exported local; `impact` would need the export to exist first) | Flagged in assessment AC5/AC6 as a pre-Phase-1 risk; no task number seen in the read task set |

**Change vs. legacy, overall:** every row above is a **future** change; nothing in this document modifies code. The table exists so Lead/owner can see, before approving any PC, exactly which symbols the approval puts in motion and how risky GitNexus already measures each one to be.

---

## Compliance against OL-F86HS2 acceptance criteria

- **AC1** (owner approves timezone/as-of, deadline meaning/validation, milestone/type/status IDs, mapping versions): PC-1 (milestones/IDs), PC-3 (deadline meaning), PC-4 (timezone/as-of) are drafted; **timezone (Asia/Ho_Chi_Minh) and the "on-time dev completion" reading in PC-3 remain owner-pending**, explicitly flagged, not silently assumed.
- **AC2** (unknown-state, reopen, historical scope/population, owner-at-event, role/permission policies recorded with evidence; deviations need approval): PC-2 (reopen/rework), PC-5 (unknown-state), PC-6 (population/scope/actor/permission) are drafted with evidence levels throughout; C1 is flagged as the one explicit, owner-approved deviation from legacy behavior (Testing→QC mapping) that still needs implementation-side impact analysis before coding (per the task's own notes).
- **AC3** (capacity/attribution/custom-field/persistence stay disabled unless evidenced/approved): Nothing in PC-1–PC-7 proposes enabling any of these; PC-6's permission-probe discussion explicitly stays interim/proposed, not an activation of a new capability.

## Open questions requiring an owner decision (not resolved by this draft)

1. **Reporting timezone**: confirm Asia/Ho_Chi_Minh, or state that UTC (the code's current, confirmed behavior) stays authoritative. *Recommended default: Asia/Ho_Chi_Minh per the plan's own proposal, since the team and its OpenProject instance are evidenced to be Vietnam-based (`proj.mecury.com.vn` default API URL, locale sample 100% English but instance-local) — but this is a recommendation, not evidence of the instance's configured timezone, which was not inspected this pass.*
2. **"On-time dev completion" rule** (PC-3): confirm the dev-handoff-status reading (recommended, as the only one consistent with C4) vs. any alternative the owner intends.
3. **User-Story C5 equivalent** (PC-2): is there a US transition that should be excluded from rework the same way Developed→In Reviewed is excluded for Task, or does C5 apply to Task only? *Recommended default: apply the same "is this move a deliberate QC re-check, not a regression" test generically — but which US transition (if any) qualifies needs owner domain knowledge, not inference from counts alone.*
4. **Hierarchy/parent-child rollup rule** (PC-6): entirely unevidenced; needs either a scoped decision ("no rollup in Phase 0") or new live sampling.
5. **Permission/visibility interim policy** (PC-6): sign off the proposed "scoped to what this token can see, not asserted as project-total" framing, since the independent probe itself remains deferred.
6. **`Testing` (status id 9) mapping** (PC-1/C1): C1 already approves mapping it to QC generically — but the owner should confirm whether it maps into `CFD_STAGES.qc.statuses` directly (making it visible to Task/Bug CFD too, if the status ever appears there) or only into a User-Story-specific mapping, since it was observed live only on User Story (4 instances) this pass.

## Evidence-level summary

Every claim above is tagged inline as **confirmed** (direct code read or live-evidence-backed), **likely** (pattern seen but not at full-population scale), **hypothesis** (plausible reading, stated verification step given), or **unknown** (explicitly unevidenced). No claim in this document is presented as confirmed without a cited file:symbol, live-evidence source (`OL-6E8NSH` pass number), or explicit "not sampled" admission.

## Owner answers (2026-12-17, Minh Pham)

| # | Question | Answer |
|---|---|---|
| 1 | Reporting timezone | Asia/Ho_Chi_Minh |
| 2 | On-time dev completion | First reaching the type's dev-complete status (Task: Developed/Done; Bug: Resolved; US: Developed/Done) on or before `effectiveDeadline` |
| 3 | C5 for User Stories | Yes: a done-stage → QC move is a re-check, not rework |
| 4 | Parent/child rollup | No rollup |
| 5 | Visibility policy | Approved: counts are scoped to work visible to the token; 404 = not visible, never "deleted" |
| 6 | `Testing` (id 9) mapping | Shared CFD QC list (applies to all types) |

Status: **PC-1…PC-7 approved as amended** (owner, 2026-12-17). Recorded in Knowns as 6 draft System Decisions (`20261217-1534-*`) awaiting the final accept. P0-03 closed.
