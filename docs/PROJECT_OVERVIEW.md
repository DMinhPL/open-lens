# OpenLens — Project Overview

One file that explains what OpenLens is, why it exists, what it does, how its numbers are calculated, and how the code is organized. The first half is for everyone; the second half (from [Architecture](#7-architecture)) is for developers.

> Current work, open bugs and decisions in progress are tracked in Knowns (`knowns task list`), not here, so this file stays accurate over time.

---

## 1. What is OpenLens?

OpenLens is a web dashboard that sits on top of an **[OpenProject](https://www.openproject.org/)** instance (the team's ticket tracker). It reads the team's tickets — called **work packages** in OpenProject — and turns them into charts, counts and lists that show delivery health at a glance:

- How much work is finished, in progress, waiting or stuck.
- Who is carrying how much open work.
- Which tickets are overdue or close to their release date.
- How work flows through the team's workflow over time.

OpenProject remains the system of record. OpenLens is mostly a read view over it; the only things it writes back are a few ticket fields edited from the Tickets page (status, % done, hours, start/due dates).

## 2. Why it exists (purpose)

| Problem | What OpenLens gives instead |
|---|---|
| OpenProject is good at managing single tickets, weak at showing the big picture. | Charts and summary cards per person and per project. |
| OpenProject's "closed" flag does not match how this team defines "done" (e.g. *Developed* is finished for a developer but not closed in OpenProject). | One set of team-specific status rules used by every chart, so the numbers agree with each other (see [Key concepts](#5-key-concepts-and-how-the-numbers-are-calculated)). |
| Project managers need team-wide numbers; developers need their own list. | Two modes: **Member** (my work) and **Manager** (the whole team of a project). |
| Turning meeting notes into tickets is manual work. | **Meeting → Tasks**: upload a meeting transcript, an automation (Make.com) generates draft tickets. |

## 3. Who uses it

| User | Mode | Typical questions |
|---|---|---|
| Developer / team member | Member | What is assigned to me? What is overdue? What did I finish this week? |
| Project manager / team lead | Manager | How is the project trending? Who is overloaded? How many tickets are overdue? Are Burnup and flow healthy? |

The mode is switched in the top bar and remembered in the browser (`localStorage`).

## 4. Core features (pages)

### Member mode — scoped to the signed-in OpenProject user

| Page | Route | What it shows |
|---|---|---|
| **Dashboard** | `/dashboard` | Summary cards (completed this week / month / quarter, open tickets, stuck tickets) and charts: history-based Burnup, Cumulative Flow (CFD), throughput, throughput by type, trend, daily type trend, cycle time, status and type donuts, stuck-ticket list. Completion dates use history when available and label fallback estimates. |
| **Tickets** | `/tickets` | Paged, filterable ticket table (status, type, search). Rows are highlighted when the Release Dev Date is near or past. Some fields can be edited inline and are saved back to OpenProject. |
| **Gantt** | `/gantt` | Timeline of ticket durations, filterable by status and type; in progress / completed / overdue at a glance. |
| **Hierarchy** | `/hierarchy` | Parent → child ticket tree drawn as a graph (React Flow + dagre). Parents outside the current filter appear as dashed "external" nodes. |
| **Workload** | `/workload` | Team workload plus all-type remaining work (Task, Bug and User Story, with Other and unmapped-status buckets), WIP per member, aging/overdue per member with an as-of timestamp, priority load, unassigned Committed vs Planned backlog, estimate coverage/remaining-effort proxy rules, and an explicitly unavailable capacity card when no capacity source is approved. Clicking a segment lists the exact tickets behind it. Dummy mode labels history-dependent values unavailable. |
| **Projects** | `/projects` | The OpenProject projects the user belongs to, each linking to OpenProject. |
| **Meeting → Tasks** | `/workflow-instructions` | Upload a meeting transcript; a Make.com scenario generates tickets and sends them back for review and editing. |
| **Settings** | `/settings` | Account, data source (live vs dummy data), default project, background wallpaper, OpenProject connection, Make.com connection. |

### Manager mode — whole team of one selected project

| Page | Route | What it shows |
|---|---|---|
| **Team Overview** | `/pm` | Summary cards (team members, open tickets, overdue tickets, completion rate), Task and Bug workload by assignee, ticket breakdowns, completion trend, flow metrics (Burnup, CFD), delivery metrics, and the **Team breakdown** table (per member: by type and by status). Every non-zero number in the table can be clicked to list its tickets. Loads progressively with a progress bar. |
| **Daily Monitor** | `/pm/daily` | Manager-mode date view with creation, milestone, remaining-work and deadline KPIs; newly overdue and no-status-movement exceptions; normalized movements; and a rolling seven-day series. Uses Asia/Ho_Chi_Minh local-day boundaries and labels incomplete or unavailable history. |
| **Flow Analytics** | `/pm/flow` | Task/Bug-only flow report: current WIP and age (7-day warning / 14-day critical defaults), Lead time (creation to verified completion), Cycle time (first In Progress to final uninterrupted completion run), time in status, weekly inflow/outflow/reopened/cancelled flow, net backlog movement with reconciliation warnings, and Time in Pending. Pending is waiting time, not a blocker signal; WIP limits are deferred. |
| **Quality Analytics** | `/pm/quality` | Task/Bug quality view: weekly Bug inflow (the Flow inflow Bug subset), unfinished Bug backlog by priority, Bug resolution at final completion (Confirmed/Closed), lead/cycle P50/P85 with eligible `n` and exclusions, workflow rework returns after QC entry, first-pass decisions, and 14-day mature reopen rate. First-pass cohorts entered QC within 7 days and completion cohorts within 14 days are disclosed as immature. Confirmed/escaped defect attribution and rework-effort ratio remain unavailable when source links/classification are absent; User Story quality is not covered. |
| Workload, Projects, Settings | as above | Same pages as Member mode. |

### Sign-in

`/login` ("Connect to OpenProject") asks for the OpenProject **instance URL** and a personal **API token**. They are stored as HTTP-only cookies and used only on the server. Without them, or when dummy mode is on, the app shows **dummy data** from `data/dummy-work-packages.json`.

## 5. Key concepts and how the numbers are calculated

These rules are the most important part of OpenLens: every chart and card uses them, so charts agree with each other. Status names are matched case-insensitively.

### 5.1 Vocabulary

| Term | Meaning |
|---|---|
| **Work package** | OpenProject's name for a ticket. Types used here: **Task**, **Bug**, **User Story** (others are counted as "Other"). |
| **Status** | The ticket's workflow state in OpenProject (e.g. *Open*, *In Progress*, *Resolved*, *Done*). |
| **Release Dev Date** | The date a work package is planned to be released to development. Stored in OpenProject custom field `customField25`. It is the authoritative deadline; OpenProject's due date is used only when it is empty. |
| **Workflow stage** | One of the five Cumulative Flow stages for Tasks and Bugs (below). |
| **Status group** | The bucket a status belongs to for counts that cover every ticket type (below). |

### 5.2 Workflow stages (Tasks and Bugs) — `core/domain/cfd-stages.ts`

| Stage | Statuses |
|---|---|
| Backlog | Open, New |
| Pending | Pending, On hold |
| In Progress | In Progress, Developing, Reopen |
| QC | Resolved, In Review, In Reviewed, Need to Review, Reviewed |
| Done | Developed, Done, Confirmed, Closed |
| *(excluded)* | Cancelled, Rejected — removed from flow charts |

An extra **Unknown stage** band appears only when status history is missing: finished work whose completion date cannot be determined yet. Statuses not in any list fall back to Backlog.

### 5.3 Status groups (all types) — `core/domain/status-groups.ts`

| Group | Task/Bug statuses (from the stages above) | User Story statuses added |
|---|---|---|
| open | Backlog stage | In Specification, Specified, Ready |
| pending | Pending stage | — |
| inProgress | In Progress stage | — |
| review | QC stage | Ready to Demo, Deployed Demo, Ready to SAT, Done SAT, Deploying, Ready to Live |
| done | Done stage | Deployed Live |
| cancelled | Cancelled, Rejected | — |

Any status not listed falls back to OpenProject's own `isClosed` flag: closed → done, otherwise → inProgress.

### 5.4 Metric definitions

| Metric | Rule | Source |
|---|---|---|
| **Open tickets** (card) | Status is exactly `Open`. | `core/domain/pm-stats.ts` |
| **Completed** (Dashboard "this week/month/quarter") | Status is *Done*, *Developed*, *Confirmed* or *Closed*. Completion dates use status history where available; current-status fallback dates are labelled estimated. | `core/domain/completion.ts`, `core/domain/stats.ts` |
| **Overdue** | Development not finished (group open, pending or inProgress) **and** deadline before today. Deadline = Release Dev Date, else due date. QC and later are never overdue. | `core/domain/pm-stats.ts` |
| **Completion rate** | `round(done / (total − cancelled) × 100)`; shown as "—" when total − cancelled = 0. Example: 10 tickets, 4 done, 2 cancelled → 50%. | `computeProjectOverview` |
| **Open development work** (Workload charts) | Tasks and Bugs in group open, pending or inProgress. QC, finished and cancelled work are excluded. | `core/domain/workload.ts` |
| **Stuck tickets** | Not Done / Cancelled / Closed and not updated for more than 2 days. | `countStuckTickets`, `core/domain/stats.ts` |
| **Release Dev warning** | Ticket row is highlighted when the Release Dev Date is within `NEXT_PUBLIC_RELEASE_DEV_WARNING_DAYS` days (default 2) or past, and the ticket is not 100% done. | `core/domain/work-package-filters.ts` |
| **Team breakdown** | Each ticket appears in exactly one type column (Tasks, Bugs, Other) and one status column (Open, Pending, Active = inProgress + review, Done, Cancelled); each set adds up to Total. | `computeMemberWorkload` |
| **Burnup & Cumulative Flow** | Built from one daily snapshot per day of the range using OpenProject status history. Burnup "completed" equals CFD Done for every day; total equals all bands. Missing history is shown as unknown/coverage, never fabricated. | `core/domain/flow.ts` |
| **Reporting time** | Calendar-day boundaries and date-only deadlines use `Asia/Ho_Chi_Minh`; historical views are explicitly as-of snapshots. | `core/domain/local-time.ts` |
| **Flow Analytics metrics** | `/pm/flow` covers Tasks and Bugs only. Lead time is creation → verified completion; Cycle time is first observed In Progress → final uninterrupted completed run. WIP is unfinished CFD-band work; aging flags use 7/14 calendar-day defaults. Time in status sums repeat stage visits; weekly flow reports inflow, outflow, reopened and cancelled separately. Net backlog movement is reconciled against those events and warns when data realities differ. “Time in Pending” describes waiting residence and is not a blocker measure. | `core/domain/flow-report.ts` |
| **Workload report metrics** | `/workload` reports all-type remaining alongside the legacy Task/Bug development workload. WIP is Task/Bug-only unfinished CFD-band work and includes Unassigned, start-not-observed and User Story-not-covered counts. Aging and overdue are per current assignee as of the report timestamp; priority load is unfinished work by priority, type and deadline bucket. Unassigned work is split into Committed, Planned backlog and Other using the glossary rules. Estimate coverage is eligible leaf items with a known estimate; remaining effort uses explicit remaining hours or estimate-minus-spent only when spent is below estimate. Capacity is unavailable until an approved capacity source exists. | `core/domain/workload-report.ts`, `app/api/openproject/workload-report-stream/route.ts` |
| **History cache** | Activity history is cached per OpenProject instance, user-token scope, ticket and current `updatedAt`, preventing permission contexts from sharing evidence. | `core/openproject/status-history-cache.ts` |

**Quality Analytics metrics** — `/pm/quality` uses Bug inflow as the Bug subset of Flow inflow; Bug resolution uses final completion, not Resolved. Rework is a workflow return at or after first QC entry, not proof of a defect. First-pass uses the first QC decision only (Task In Reviewed → Done; Bug Resolved → Confirmed; Developed → In Reviewed is a re-check) and excludes 7-day immature entries. Reopen observes the first completion transition for 14 days and excludes immature completions. Missing attribution/classification is unavailable, never a fabricated rate; User Stories are not covered. See [GLOSSARY.md](../GLOSSARY.md) for canonical terms.

## 6. Glossary (quick)

**Burnup** — chart of total scope vs completed work over time. **CFD (Cumulative Flow Diagram)** — stacked bands showing how many tickets sit in each workflow stage per day. **Throughput** — tickets finished per period. **Dummy data** — bundled sample tickets; history-dependent metrics are explicitly unavailable in dummy mode and are labelled accordingly. **Make.com** — the automation service behind Meeting → Tasks. Canonical definitions of domain terms live in [GLOSSARY.md](../GLOSSARY.md).

---

## 7. Architecture

```mermaid
flowchart LR
  U[Browser<br/>React UI] -->|fetch / SSE| API[Next.js server<br/>app/api/**]
  API -->|REST API v3<br/>API token from cookie| OP[(OpenProject)]
  API -->|dummy mode| D[(data/dummy-work-packages.json)]
  API -->|multipart webhook| MK[Make.com scenario]
  MK -->|POST callback| API
```

Principles (from [docs/app-structure-reference.md](app-structure-reference.md)):

1. **Routing is thin** — `app/` maps URLs to features and hosts API route handlers only.
2. **Features are self-contained** — each page's UI lives in `feature/<feature>/`.
3. **One-way dependencies** — `app → feature → components → core`; never the reverse.
4. **Secrets stay on the server** — the browser only calls the app's own `/api/**`; the OpenProject token lives in an HTTP-only cookie.
5. **Business logic is pure** — metrics live in `core/domain/` with no React/Next imports, so they can be checked by scripts.

```mermaid
flowchart TD
  app["app/ — routes & API handlers"] --> feature["feature/ — page UIs"]
  feature --> components["components/ — shared UI (ui/, layout/, dashboard/)"]
  components --> core["core/ — domain logic, API clients, state"]
  feature --> core
  app --> core
```

### Tech stack

| Concern | Choice |
|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling / UI | Tailwind CSS 4, shadcn/ui + Radix UI, lucide icons, next-themes (dark mode) |
| State | Redux Toolkit (user, projects, common state) + React contexts (filters, mode, sidebar) |
| Charts | Chart.js (react-chartjs-2), Recharts |
| Graph | `@xyflow/react` + `@dagrejs/dagre` |
| Dates | date-fns, react-day-picker |
| Package manager | pnpm |
| Deployment | Docker (Node 22 Alpine), port 9999 |

## 8. Folder structure

```text
open-lens/
├── app/                       Routes (thin) and API route handlers
│   ├── (app)/                 Signed-in pages: dashboard, tickets, gantt, hierarchy, workload,
│   │                          projects, pm, settings, workflow-instructions, [...segment] (catch-all)
│   ├── login/                 Connect to OpenProject
│   ├── api/                   Server endpoints (see §9)
│   └── page.tsx               Redirects "/" to /dashboard
├── feature/                   One folder per page: <name>-page.tsx + components/
│   ├── dashboard/  tickets/  gantt/  hierarchy/  pm/  settings/  auth/  workflow-instructions/
├── components/
│   ├── ui/                    shadcn primitives (button, card, dialog, table, …)
│   ├── layout/                Sidebar, top bar, project picker, date-range picker, mode toggle
│   └── dashboard/             Shared chart pieces (workload chart, chart help dialog)
├── core/
│   ├── domain/                Pure business logic: types, stats, status groups, CFD stages,
│   │                          flow snapshots, PM report, workload, filters, date ranges
│   ├── openproject/           OpenProject access: client facade, real API, dummy data,
│   │                          settings (cookies), links, status-history cache
│   ├── workflow-instructions/ Make.com client, job store, Meeting → Tasks hooks
│   ├── streaming/             Server-Sent Events + parallel paginated fetching
│   ├── api/                   Browser-side HTTP helpers and RTK slice
│   ├── store/                 Redux store and slices
│   ├── colors/  appearance/   Chart colors, status/type colors, wallpaper
│   └── *-context.tsx          Filters, mode (member/manager), sidebar contexts
├── data/                      Dummy work packages for demo mode
├── scripts/                   Check and audit scripts (see §11)
├── docs/                      Architecture standard, streaming guide, plans, agent setup
├── GLOSSARY.md                Domain terms
├── Dockerfile, compose.yaml   Container build and run
└── AGENTS.md / CLAUDE.md      Rules for AI coding agents
```

## 9. Data flow and API

**OpenProject access.** Every server call goes through `core/openproject/openproject-client.ts`, a thin dispatcher. It reads the connection from cookies (`getOpSettings`) and calls either the real API (`openproject-api.ts`) or the dummy data (`openproject-dummy.ts`).

**Progressive loading.** Large project reports are fetched page by page in parallel; after each page the server sends a partial result to the browser over Server-Sent Events, so the Team Overview fills in with a progress bar. See [docs/progressive-paginated-stream.md](progressive-paginated-stream.md).

**Status history.** For accurate Burnup/CFD, the server reads each ticket's activity history from OpenProject, with limited concurrency and a server-side cache (`status-history-cache.ts`).

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/login` | POST / DELETE | Save or clear the OpenProject URL + token cookies |
| `/api/settings` | GET / PATCH | Read connection state; toggle dummy data |
| `/api/openproject/me` | GET | Current OpenProject user |
| `/api/openproject/projects` | GET | Projects of the user |
| `/api/openproject/statuses` | GET | All OpenProject statuses (with `isClosed`) |
| `/api/openproject/work-packages` | GET | Work packages (filtered) |
| `/api/openproject/work-packages/[id]` | PATCH | Update status, % done, hours, start/due date |
| `/api/openproject/stats` | GET | Dashboard statistics |
| `/api/openproject/pm-report` | GET | Team Overview report (single JSON response) |
| `/api/openproject/pm-report-stream` | GET | Team Overview report, streamed (SSE) |
| `/api/openproject/workload-report-stream` | GET | Workload report, streamed (SSE): all-type remaining, WIP/aging/overdue, priority, unassigned and estimate coverage |
| `/api/workflow-instructions` | POST | Send a meeting transcript to Make.com |
| `/api/workflow-instructions/verify` | POST | Test the Make.com webhook credentials |
| `/api/workflow-instructions/callback` | POST / GET | Make.com posts generated tickets back; browser polls the job |

**Meeting → Tasks flow.** Browser uploads title + file → server posts it to the user's Make.com webhook with a `jobId` → Make.com generates tickets → Make.com calls `/callback` with the `jobId` → browser, which polls the job, shows the generated tickets for editing. Make.com credentials are entered in Settings and stored in the browser's `localStorage`.

## 10. Configuration and running

### Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Default OpenProject URL used for links | `https://proj.mecury.com.vn` |
| `USE_DUMMY_DATA` | `"false"` = use live OpenProject data by default | dummy data |
| `NEXT_PUBLIC_RELEASE_DEV_WARNING_DAYS` | Days before the Release Dev Date to start highlighting | `2` |

The OpenProject URL/token and Make.com credentials are **not** environment variables; each user enters them in the app. Copy `.env.example` to `.env` for local values.

### Run locally

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm build && pnpm start
pnpm lint
npx tsc --noEmit  # type check
```

### Run with Docker

```bash
docker compose up --build   # http://localhost:9999, reads .env
```

## Phase 5

Manager-only member detail now includes owner-at-event credit, on-time baseline versus current-deadline proxy, deadline slippage, unavailable-item disclosure, and neutral member quality cohorts. Team overview delivery cards show baseline/proxy and slippage without ranking members; overdue open work remains separate.

## 11. Scripts

| Script | Purpose |
|---|---|
| `scripts/check-member-breakdown.ts` | Checks the Team breakdown / PM card rules (`npx tsx scripts/check-member-breakdown.ts`). |
| `scripts/check-workload.ts` | Checks the open Task/Bug workload rules and click-through lists. |
| `scripts/audit-burnup-cfd-live.mjs` | Read-only audit of Burnup vs CFD against a live project (`OP_URL`, `OP_TOKEN` env vars; never prints the token). |
| `scripts/generate-dummy-data.mjs` | Regenerates `data/dummy-work-packages.json`. |

There is no test framework yet; these scripts are the automated checks for domain logic.

## 12. Developer tooling and workflow

| Tool | Role |
|---|---|
| **Knowns** (`.knowns/`, `knowns` CLI / MCP) | Tasks, progress, project memory and decisions. Source of truth for current work. |
| **GitNexus** (`.gitnexus/`) | Code knowledge graph: callers, execution flows, impact analysis before edits, change detection before commits. |
| **AGENTS.md / CLAUDE.md** | Rules for AI agents: plan first, run impact analysis before editing, verify (lint, type check, scripts) before marking work done. |
| **docs/plans/** | Approved implementation plans for larger changes. |

Where to find what:

| Need | Look in |
|---|---|
| Domain terms | [GLOSSARY.md](../GLOSSARY.md) |
| Architecture rules | [docs/app-structure-reference.md](app-structure-reference.md) |
| Streaming design | [docs/progressive-paginated-stream.md](progressive-paginated-stream.md) |
| Agent tooling setup | [docs/ai-agent-setup-gitnexus-knowns.md](ai-agent-setup-gitnexus-knowns.md) |
| Current tasks | Knowns (`knowns task list --plain`) |
