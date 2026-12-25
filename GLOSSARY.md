# open-lens

A read-only dashboard over an OpenProject instance's work, used to spot delivery risk, throughput and workload across projects.

## Language

**Release Dev Date**:
The date by which a **Work Package** is planned to be released to development, as recorded on that Work Package in OpenProject.
_Avoid_: customField25, release date, due date

**Workflow Stage**:
A Cumulative Flow stage for Task and Bug work packages. The five stages are Backlog, Pending, In Progress, QC, and Done; their status mappings are defined in `core/domain/cfd-stages.ts`.

**Principal / PrincipalRef**:
A person reference identified by a stable OpenProject principal ID rather than by display name. `PrincipalRef` states are `known` (with ID, name, and href), `unassigned` (no assignee link), `unknown` (identity evidence is absent or unusable), and `forbidden` (the linked identity cannot be viewed with current credentials).

**Reporting Context**:
Typed metadata describing which instance and project a result covers, the visible population and its coverage, the Asia/Ho_Chi_Minh time basis, as-of moment and optional range, whether the population is a snapshot or event population, its provenance, and the mapping version.

**Daily Monitor**:
The Manager-mode `/pm/daily` snapshot of date-exact creation/deadline KPIs and current-status exceptions.

**Remaining mapped work**:
All visible work types in open, pending, in-progress, or review status groups; cancelled and completed work are excluded.

**All-type remaining**:
The `/workload` population of Task, Bug, and User Story tickets in open, pending, in-progress, or QC/review groups. Other work types and unmapped statuses are reported separately with ticket drill-downs.

**WIP per member**:
The `/workload` breakdown of the P2-02 WIP definition (started, unfinished, not cancelled, Task/Bug only) by current assignee, with Unassigned, start-not-observed, and User Story-not-covered reported explicitly.

**Completion date**:
The start of the final uninterrupted run of completed statuses (Done, Developed, Confirmed or Closed) in a ticket's status history, so a reopened ticket is dated by its last completion. Without history, the closed date (or last update) is used and labelled estimated.
_Avoid_: first completion

**Development completion (delivery)**:
For Team delivery reliability only: the first status event in the selected range into Developed or Done for a Task, or into Resolved for a Bug. It measures when development finished, so it differs from **Completion date**.

**Newly overdue**:
Unfinished development work whose effective deadline crossed from not overdue on the prior local day to overdue on the selected local day, requiring historical evidence.

**No status movement**:
An unfinished started ticket with no verified workflow-stage movement during the observation period. This is an exception signal, not a productivity score.

**History coverage**:
The count and state of Task/Bug history evidence loaded for a report (complete, partial, empty, denied, failed or unavailable). Failed history of other types, such as User Stories, does not affect it. Unknown history is not fabricated.

**WIP (work in progress)**:
The current count of unfinished Task/Bug work in the CFD bands (Backlog, Pending, In Progress, QC and explicitly reported unknown stage). WIP limits are not configured in Phase 2.

**Aging**:
Calendar time spent by current work in its CFD stage, or since the first observed start for work-item age. Flow warnings default to 7 days and critical flags to 14 days; unknown history is not shown as zero.

**Lead time**:
Calendar time from a Task/Bug ticket's creation to its verified **Completion date**. Tickets with an estimated completion date, or completed before their creation date, are excluded and counted.

**Cycle time**:
Observed calendar time from a Task/Bug ticket's first transition into the exact status In Progress to its verified **Completion date**. Tickets with no observed In Progress start, an estimated completion date, or a completion before the start are excluded and counted by reason. Lead and cycle time percentiles use the nearest-rank method.

**Stage age**:
Calendar elapsed time since the latest observed entry into the ticket's current CFD stage. Team defaults flag 7 days as warning and 14 days as critical; these are configurable, not universal.

**Work item age**:
Calendar elapsed time since the first observed In Progress transition. If that start was not observed, the value is unknown rather than zero.

**Time in status**:
Elapsed residence in a CFD stage, not active work. Repeat visits are summed and clipped to the selected Asia/Ho_Chi_Minh reporting range; P85 uses the nearest-rank percentile method.

**Inflow**:
Task/Bug tickets created in a reporting bucket.

**Bug inflow**:
Distinct Bug tickets created in each half-open weekly bucket using the Asia/Ho_Chi_Minh reporting calendar. It is the Bug subset of Flow Analytics inflow; User Stories are not covered.

**Bug backlog**:
The current unfinished Bug population, excluding completed and cancelled/rejected statuses, grouped by OpenProject priority. A missing priority is reported explicitly as **No priority**.

**Quality Analytics**:
Manager-mode `/pm/quality`, covering Bug inflow and unfinished Bug backlog by priority. Cards identify their units, population and time window; unavailable metrics include a reason and are never shown as fabricated zeroes.

**Unavailable metric reasons**:
Use `unavailable — pending` when a Phase 4 metric is not built, and `unavailable — no data` when its required source or classification is absent (for example, no Bug-to-ticket link, Environment 0/88, or no rework-hour classification).

**Outflow / throughput**:
Distinct Task/Bug tickets whose resolved completion date falls in a reporting bucket. Weekly buckets are Monday-start Asia/Ho_Chi_Minh weeks; a week clipped by the range or not yet over is marked partial.

**Reopened**:
A ticket transitioning out of a completed status into a non-completed, non-cancelled status; event and distinct-ticket counts are reported separately.

**Net backlog movement**:
The change in unfinished CFD-band count between the start and end of a weekly bucket or selected range. Unfinished includes Backlog, Pending, In Progress, QC, and explicitly reported unknown stages.

**Committed vs planned backlog**:
For unassigned unfinished P3-01 work, Committed has an effective deadline or has started (In Progress or QC). Planned backlog has no effective deadline and remains in Backlog. Pending work without a deadline is retained in the explicit Other unassigned bucket.

**Estimate coverage**:
Known estimated items divided by eligible unfinished leaf items, reported as a count and percentage. A zero-coverage result is unavailable, not zero.

**Remaining effort (proxy)**:
An explicit remaining effort is preferred. When absent, estimate minus spent is a proxy only when spent is below estimate; an exhausted estimate is unknown, and items without an estimate are unavailable.

**Capacity load**:
The future pure calculation is remaining hours divided by available hours. The workload UI currently reports unavailable because no capacity source is approved; overload risk is represented by counts and aging.

**Bug resolution**:
The final observed completion date for a Bug, resolved through the shared completion rule. Weekly resolved Bugs are the Bug subset of PM throughput.

**Rework rate**:
Distinct Task/Bug items with at least one backward CFD-stage move after a QC-stage entry, divided by the QC-entry cohort. It is a workflow return metric, not proof of a defect.

**Rework frequency**:
The number of workflow return events in the reporting range, with average events per returned item shown separately.

**Workflow return**:
A backward CFD-stage move among Backlog, Pending, In Progress, and QC, excluding Developed → In Reviewed and completed → Reopen transitions. The event actor is recorded separately from the current assignee.

**First-pass acceptance / return**:
The first QC decision after the first QC-stage entry. Pass means Task In Reviewed → Done or Bug Resolved → Confirmed (or another completed status); return means the first backward move off QC. Developed → In Reviewed is a re-check, not a decision.

**Reopen rate**:
Completed Task/Bug items whose first completion transition in the selected range is followed by a move to a non-completed, non-cancelled status within 14 days, divided by the mature completed cohort. Each completion is counted once; the 14-day window is configurable.

**Immature cohort**:
An item whose first QC entry or completion is too recent to observe its full decision or reopen window as of the report date. Immature items are excluded from the denominator and disclosed with a count.

**Unavailable defect metric**:
A confirmed defect rate, escaped defect rate, or rework effort ratio shown as unavailable when the required attribution/classification evidence is absent. Bug count divided by all tickets is not a defect rate; current evidence lacks Bug → originating ticket links, Environment values (0/88 Bugs), and rework-hour classification.

**Pending duration**:
The summed, range-clipped residence time a Task or Bug spends in the Pending CFD stage across repeat visits. It is labelled “Time in Pending — not a blocker signal”; it does not infer blocking or cause.
# Phase 5 terms

**On-time development delivery**: first Task/Bug dev-complete transition in range, credited to the owner at the event. Baseline compares with the original effective deadline reconstructed at first In Progress from deadline-change history (never today's value). A ticket with no deadline at that moment, or with uncertain deadline history, is proxy-only: the current-deadline proxy is a separate cohort and never combined. Rates show on-time / eligible with a percentage, and N/A when nobody is eligible.

**Development overdue — Tasks & Bugs**: the Overdue tickets rule (Open, Pending or In Progress group, effective deadline before the local today) restricted to Task and Bug. QC-stage, completed and cancelled work is never overdue. Shown in the delivery panel; per member it uses the current assignee.

**Deadline slippage**: latest effective deadline minus original reconstructed deadline in calendar days; a missed item extended later remains late against baseline.

**Member quality cohort**: first-pass, rework, and reopen signals credited to the owner at the relevant QC or completion event, shown with sample size and low-confidence disclosure rather than rankings or blame.


**Remaining (Team breakdown)**: Open + Pending + Active tickets of any type for a member, current snapshot: everything not finished and not dropped, QC and acceptance included. Wider than Development workload, which counts Task/Bug in Open, Pending or In Progress only.

**Unmapped status**: a status name in none of the shared mappings (CFD stages, Cancelled/Rejected, User Story list), even if OpenProject's catalog has it. Flow charts show such Task/Bug tickets in their own "Unmapped status" band, never Backlog. The Team breakdown still places them by OpenProject's closed flag (Done if closed, otherwise Active) and reports their count below the table; /workload keeps them out of its population and lists them as unmapped.

# Story Map terms

**Story Map**: a parking lot diagram of a project's User Stories (`/pm/stories`, Team menu; replaces the Hierarchy page). Stories are grouped by Epic ("No Epic" last; an Epic from another project is marked "outside this project") and drawn as energy batteries. The story's own status (Ready to Demo … Deployed Live) is a label and never changes the progress, even at 100%. Shown (*listed*): every unfinished story, plus Complete stories whose finish date (latest verified completion in the roll-up) is inside the selected range. Selecting a battery opens its **chest** (crate): a full-screen view of its child stories and direct work, each linking to OpenProject. Spec: specs/2026-12-25/story-map-parking-lot-diagram.

**Story roll-up**: the unique Task, Bug and Feedback items directly under a story or under any of its descendant User Stories, at any depth, each work package counted once (sub-tasks under a Task do not count). *Eligible* work leaves out Cancelled and Rejected, which are reported as *cancelled*. Progress = (done (Developed, Done, Confirmed, Closed) + 80% × work in QC (Resolved and other QC statuses, current status only)) ÷ eligible, count-weighted; QC work still counts as not done in done/total and for Complete. Without QC work: children at 8/8, 4/6 and 3/6 give the parent 15/20 = 75%, not the average of their percentages. *Remaining* = eligible − done. With nothing eligible the progress is **N/A**. Epic rack roll-ups and project counts also use unique work packages, so a parent and its child stories are never counted twice.

**Energy battery**: how the Story Map draws an Epic or a User Story: a battery cell charged from the bottom to its roll-up progress, coloured by charge level (red 0–24%, orange 25–49%, amber 50–74%, lime 75–99%, green 100%), with a bolt while in progress, a red blink when it needs attention, and its label (in the state colour) underneath, headed by a type tag (EPIC or USER STORY; work cards carry TASK, BUG or FEEDBACK) in the work package type colours. The page shows a **reactor core** holding the project's charge (the project roll-up: every Epic's unique work, with the QC credit), wired by power cables to one **Epic battery** per Epic; energy flows along each cable from its battery into the core while the battery holds any charge (above 0%; a 0% or N/A Epic's cable carries none), and the core pulses brighter and faster as it nears 100%. Each Epic battery is charged with the Epic's whole roll-up (each work package once). Selecting a battery **unlocks** it like a chest: an Epic brings out its top-level stories as story batteries plus its Epic work as package cards; a story brings out its child stories and direct work; any child battery can be unlocked in turn, at any depth, with a breadcrumb back up. A child story that finished before the range still appears inside its unfinished parent, marked "finished earlier". Search only hides Epic batteries (keeping those whose name or stories match, marked with the matches inside) and never changes a roll-up. There is no flat list view.

**Incomplete roll-up**: a roll-up that cannot be trusted as complete: data still loading (… mark), or a child link (`_links.children`) points at a work package that was not loaded, e.g. another project or no access (! mark). Parent links that loop between stories are reported, and those stories are shown at the top level.

**Work card fill**: in an unlocked chest each work item is labelled Done, In QC, In work or Not started; an overdue item carries a red Overdue tag.

**Story battery states** (one per battery, from the roll-up, checked in this order):
- **Not broken down**: no eligible work ("no work yet", or all Cancelled / Rejected); progress N/A.
- **Needs attention**: work in the roll-up is overdue (the Overdue tickets rule), or the story's target date has passed and it is not complete.
- **Complete**: every eligible work item in the roll-up is done (the battery is fully charged).
- **In progress**: some work is done or has left Backlog, not all is done.
- **Not started**: no work is done or past Backlog.

**Story target date**: the story's due date, or the latest due date in its roll-up when the story has none.

**Epic work**: Task, Bug or Feedback items whose parent is an Epic rather than a User Story. They count in the Epic battery and show as cards when the Epic is unlocked, but are not a story. Work with no parent is not on the Story Map.
