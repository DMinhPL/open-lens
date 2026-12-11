import type { CfdStage } from "@/core/domain/cfd-stages";
export type WorkPackageStatus =
  | "New"
  | "In progress"
  | "On hold"
  | "Closed";
export type WorkPackagePriority = "Low" | "Normal" | "High" | "Immediate";

export interface WorkPackage {
  id: number;
  subject: string;
  type: string;
  status: WorkPackageStatus;
  statusLabel?: string; // exact status title returned by OpenProject
  priority: WorkPackagePriority;
  priorityLabel?: string; // exact priority title returned by OpenProject
  project: string;
  projectId?: number; // extracted from OpenProject's `_links.project.href`
  parentId?: number; // extracted from OpenProject's `_links.parent.href`
  parentTitle?: string; // OpenProject's `_links.parent.title`
  assignee: string;
  author: string;
  createdAt: string; // ISO date
  updatedAt: string; // ISO date
  closedAt?: string; // ISO date, present if status is Closed
  startDate?: string; // yyyy-MM-dd, from OpenProject's `startDate`
  derivedDueDate?: string; //yyyy-MM-dd, from OpenProject's `startDate`
  dueDate?: string; //yyyy-MM-dd, from OpenProject's `startDate`
  customField25?: string; //yyyy-MM-dd, from OpenProject's `releaseDevDate`
  percentDone: number; // 0-100
  spentHours?: number; // total logged time in hours, from OpenProject's `spentTime` duration
}

/** Inclusive calendar-day range selected in the top bar; both ends are yyyy-MM-dd, evaluated as UTC days. */
export interface DateRange {
  from: string;
  to: string;
}

/** Bucket size for the completion trend, derived from the selected range's length. */
export type TrendGranularity = "week" | "month" | "quarter";

export interface TrendPoint {
  label: string;
  periodStart: string; // ISO date
  completed: number;
}

export interface StatusBreakdown {
  status: string;
  count: number;
}

export interface TypeBreakdown {
  type: string;
  count: number;
}

export interface DailyTypeTrendPoint {
  label: string; // e.g. "7/24"
  date: string; // ISO date, start of day (UTC)
  byType: Record<string, number>; // tickets created that day, keyed by type
}

export interface TypeThroughput {
  type: string;
  created: number; // tickets of this type created within the selected date range
  completed: number; // tickets of this type completed within the selected date range
}

export interface BurnupPoint {
  label: string; // e.g. "7/24"
  date: string; // ISO date, start of day (UTC)
  completed: number; // cumulative Task/Bug tickets done as of this day
  total: number; // cumulative Task/Bug tickets in scope (created) as of this day
}

export interface ThroughputPoint {
  label: string;
  date: string; // ISO date, start of the weekly bucket (UTC)
  completedCount: number;
}

export interface CycleTimePoint {
  id: number;
  label: string;
  completedDate: string;
  cycleTimeDays: number;
  type: string;
  statusLabel?: string;
  assignee: string;
  project: string;
  createdAt: string;
}

/** Stage keys are derived from CFD_STAGES so chart data cannot drift from its stage definitions. */
export type CfdPoint = { label: string; date: string } & Record<CfdStage, number>;

export interface StatusTransition { at: string; status: string; }
export type StatusHistoryById = ReadonlyMap<number, readonly StatusTransition[]>;
export interface FlowHistoryCoverage { loaded: number; total: number; }

export interface WorkloadEntry {
  key: string; // assignee, priority, or project name
  count: number;
}

/** Open Task/Bug workload split for one assignee, priority, or project. */
export interface TaskBugWorkloadEntry {
  key: string;
  taskCount: number;
  bugCount: number;
  /** The tickets behind the bar, so a click can list them. Set by `computeOpenTaskBugWorkload`. */
  tickets?: MemberTicketRef[];
}

export interface DashboardStats {
  completedThisWeek: number;
  completedThisMonth: number;
  completedThisQuarter: number;
  openCount: number;
  trend: TrendPoint[];
  statusBreakdown: StatusBreakdown[];
  recent: WorkPackage[];
}

export type WorkloadGroupBy = "assignee" | "priority" | "project";

/**
 * Trimmed-down view of OpenProject's `UserModel` (see spec.json.json →
 * components.schemas.UserModel). Only the fields OpenLens actually reads.
 */
export interface OpenProjectUser {
  id: number;
  name: string;
  login: string;
  firstName: string;
  lastName: string;
  email: string | null;
  avatar: string | null;
  status: string;
  admin: boolean;
}

/**
 * Trimmed-down view of OpenProject's `ProjectModel` (see spec.json.json →
 * components.schemas.ProjectModel).
 */
export interface OpenProjectProjectSummary {
  id: number;
  identifier: string;
  name: string;
  active: boolean;
}

/** A direct user membership returned for one OpenProject project. */
export interface OpenProjectProjectMember {
  id: number;
  name: string;
}

/** Response shape of `GET /api/openproject/work-packages?projectId=...` — the Workload page's full-team view. */
export interface ProjectWorkloadResponse {
  workPackages: WorkPackage[];
  members: OpenProjectProjectMember[];
}

/**
 * Per-member rollup of a project's Task/Bug work packages — the Project Manager mode's
 * equivalent of one row in the single-user Dashboard, but for every assignee on the team.
 */
export interface MemberWorkloadStat {
  memberId: number; // 0 for an assignee with no matching project membership (e.g. left the team)
  memberName: string;
  // By type: taskCount + bugCount + otherTypeCount = totalCount.
  taskCount: number;
  bugCount: number;
  otherTypeCount: number; // User Story, Epic, ...
  // By status group (see core/domain/status-groups.ts): these five add up to totalCount.
  openCount: number; // not started: Open, New, and User Stories in specification
  pendingCount: number;
  activeCount: number; // in progress, QC, acceptance, release
  doneCount: number;
  cancelledCount: number;
  overdueCount: number; // past deadline and development not yet finished
  totalCount: number;
  /** The tickets behind the counts, so the table can list the tickets in any cell. */
  tickets: MemberTicketRef[];
}

/** One ticket in a Team breakdown row, already sorted into the row's columns. */
export interface MemberTicketRef {
  id: number;
  subject: string;
  type: string;
  status: string;
  deadline: string | null; // Release Dev Date, or the due date when that is empty
  typeColumn: "task" | "bug" | "other";
  statusColumn: "open" | "pending" | "active" | "done" | "cancelled";
  overdue: boolean;
}

/** Project-wide totals backing the Project Manager mode's summary stat cards. */
export interface ProjectOverviewStats {
  totalCount: number;
  openCount: number; // status exactly "Open" (OL-HWBMAB)
  doneCount: number;
  cancelledCount: number;
  overdueCount: number; // past deadline and development not yet finished
  memberCount: number;
  completionRate: number | null; // doneCount / (totalCount - cancelledCount), 0-100 rounded; null when undefined
}

/** Compact, chart-ready response used by Project Manager mode. */
export interface ProjectManagerReport {
  overview: ProjectOverviewStats;
  memberStats: MemberWorkloadStat[];
  workload: TaskBugWorkloadEntry[];
  statusBreakdown: StatusBreakdown[];
  typeBreakdown: TypeBreakdown[];
  trend: TrendPoint[];
  burnup: BurnupPoint[];
  cfd: CfdPoint[];
  throughput: ThroughputPoint[];
  cycleTime: CycleTimePoint[];
  flowHistory: FlowHistoryCoverage;
  generatedAt: string;
}

/** Cache key and request parameters for the compact Project Manager report. */
export interface ProjectManagerReportQuery {
  projectId: number;
  range: DateRange;
}

/** Response shape of `GET /api/settings` — shared between any page that needs to
 * know the connection state (Settings page, Projects page, ...). */
export interface OpenProjectSettings {
  hasCredentials: boolean;
  instanceUrl: string | null;
  useDummyData: boolean;
}

/**
 * Trimmed-down view of OpenProject's `StatusModel` (see spec.json.json →
 * components.schemas.StatusModel).
 */
export interface OpenProjectStatus {
  id: number;
  name: string;
  isClosed: boolean;
  color: string | null;
  isDefault: boolean;
  position: number;
  legacy_id?: number;
}

/** Result of submitting a workflow instruction to the configured Make.com webhook. */
export interface WorkflowInstructionSubmission {
  ok: boolean;
  status: number; // HTTP status returned by the Make.com webhook
  jobId: string; // correlates this submission with its `/callback` completion signal
}

/** Lifecycle of a workflow-instruction job, tracked until the Make.com scenario calls `/callback`. */
export type WorkflowInstructionJobStatus = "pending" | "completed" | "error";

/** A single actionable ticket generated by the Make.com scenario from a meeting transcript. */
export interface WorkflowInstructionTicket {
  title: string; // "[TEAM] [PROJECT] | Short title"
  description: string;
  solution: string;
  assignedTo: string;
  deadline: string;
}

/** Polled shape of `GET /api/workflow-instructions/callback?jobId=...`. */
export interface WorkflowInstructionJobState {
  status: WorkflowInstructionJobStatus;
  message?: string;
  html?: string;
  tickets?: WorkflowInstructionTicket[];
  receivers?: string[];
}
