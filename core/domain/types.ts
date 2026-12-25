import type { DevWorkType, DevWorkTypeKey } from "@/core/domain/work-types";
import type { CfdStage } from "@/core/domain/cfd-stages";
import type { WorkPackagePrincipals } from "@/core/domain/identity";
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
  childIds?: number[]; // OpenProject's `_links.children` ids; absent when OpenProject sent no children link
  assignee: string;
  author: string;
  principals?: WorkPackagePrincipals;
  createdAt: string; // ISO date
  updatedAt: string; // ISO date
  closedAt?: string; // ISO date, present if status is Closed
  startDate?: string; // yyyy-MM-dd, from OpenProject's `startDate`
  derivedDueDate?: string; //yyyy-MM-dd, from OpenProject's `startDate`
  dueDate?: string; //yyyy-MM-dd, from OpenProject's `startDate`
  customField25?: string; //yyyy-MM-dd, from OpenProject's `releaseDevDate`
  percentDone: number; // 0-100
  spentHours?: number; // total logged time in hours, from OpenProject's `spentTime` duration
  estimatedHours?: number; // explicit estimate from OpenProject's `estimatedTime`
  remainingHours?: number; // explicit remaining effort from OpenProject's `remainingTime`
  derivedEstimatedHours?: number; // derived estimate, normally parent/child aggregate
  derivedRemainingHours?: number; // derived remaining effort, normally parent/child aggregate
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
  /** The range clips this bucket, or it has not ended yet. */
  partial?: boolean;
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
  date: string; // ISO date: Monday 00:00 Asia/Ho_Chi_Minh of the week
  completedCount: number;
  /** The range clips this week, or it has not ended yet. */
  partial: boolean;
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
/** An observed transition between CFD stages, retained for lifecycle metrics. */
export interface StageTransition { at: string; stage: CfdStage; }
export type CompletionSource = "history" | "fallback";
export interface HistoryCoverage {
  total: number; loaded: number; cached: number; empty: number; denied: number; failed: number; aborted: number;
  /** The same counters for Task/Bug tickets only, the population the flow charts use (C6). */
  taskBug?: { empty: number; denied: number; failed: number; aborted: number };
}
export interface HistoryProgress { phase: "history"; receivedCount: number; totalCount: number; coverage: HistoryCoverage; }
export interface FlowHistoryCoverage {
  loaded: number;
  total: number;
  complete: number;
  empty: number;
  denied: number;
  failed: number;
  unsupported: number;
  partial: number;
  aborted: number;
  terminal: "complete" | "partial" | "error" | "unsupported";
}

export type AgingFlag = "ok" | "warning" | "critical" | "unknown";
export interface FlowAgingRow extends MemberTicketRef {
  stage: CfdStage;
  stageAgeDays: number | null;
  itemAgeDays: number | null;
  assignee: string;
  agingFlag: AgingFlag;
}
export interface FlowResidenceSummary {
  stage: CfdStage;
  type: DevWorkType;
  medianDays: number | null;
  p85Days: number | null;
  n: number;
  excludedNoHistory: number;
  excludedUnknownInitialState: number;
  lowConfidence: boolean;
  /** The `n` tickets behind the median/P85, so the count can be drilled into. */
  tickets: MemberTicketRef[];
}

export interface FlowPendingDuration {
  ticket: MemberTicketRef;
  type: DevWorkType;
  pendingDays: number;
}

export interface FlowPendingSummary {
  type: DevWorkType;
  medianDays: number | null;
  p85Days: number | null;
  n: number;
  lowConfidence: boolean;
}

export interface FlowNetMovementPoint {
  label: string;
  date: string;
  partial: boolean;
  unfinishedStart: number;
  unfinishedEnd: number;
  netMovement: number;
  inflow: number;
  outflow: number;
  reopened: number;
  cancelledFromUnfinished: number;
  reconciliation: number;
  reconciliationDifference: number;
  dataQualityWarning: string | null;
}

export interface FlowWeeklyBucket {
  label: string;
  date: string;
  partial: boolean;
  inflow: number;
  outflow: number;
  reopened: number;
  reopenedEvents: number;
  cancelled: number;
  cancelledFromUnfinished: number;
  netMovement: number;
  unfinishedStart: number;
  unfinishedEnd: number;
  reconciliation: number;
  reconciliationDifference: number;
  dataQualityWarning: string | null;
  tickets: { inflow: MemberTicketRef[]; outflow: MemberTicketRef[]; reopened: MemberTicketRef[]; cancelled: MemberTicketRef[] };
}

export interface QualityBugInflowBucket {
  label: string;
  date: string;
  partial: boolean;
  count: number;
  tickets: MemberTicketRef[];
}

export interface QualityBugBacklogBucket {
  key: string;
  count: number;
  tickets: MemberTicketRef[];
}

export interface QualityMetricSummary {
  p50Days: number | null;
  p85Days: number | null;
  n: number;
  excludedStartNotObserved: number;
  lowConfidence: boolean;
}

export interface QualityResolvedBugBucket {
  label: string;
  date: string;
  partial: boolean;
  count: number;
  tickets: MemberTicketRef[];
}

export interface QualityReturnEvent {
  ticketId: number;
  from: string;
  to: string;
  at: string;
  actor?: import("@/core/domain/identity").PrincipalRef;
  owner: string;
}

export interface QualityReworkItem extends MemberTicketRef {
  returnEvents: QualityReturnEvent[];
}

export interface QualityReworkReport {
  label: string;
  cohortCount: number;
  returnedItemCount: number;
  ratePercent: number;
  returnEventCount: number;
  frequencyPerReturnedItem: number | null;
  items: QualityReworkItem[];
}

export interface QualityDecisionSummary {
  type: DevWorkType | "Total";
  passCount: number;
  returnCount: number;
  decidedCount: number;
  passRatePercent: number | null;
  returnRatePercent: number | null;
  noDecisionCount: number;
  immatureCount: number;
  passTickets: MemberTicketRef[];
  returnTickets: MemberTicketRef[];
  noDecisionTickets: MemberTicketRef[];
  immatureTickets: MemberTicketRef[];
}

export interface QualityFirstPassReport {
  byType: QualityDecisionSummary[];
  diagnostics: string[];
}

export interface QualityReopenReport {
  windowDays: number;
  matureCount: number;
  reopenedCount: number;
  ratePercent: number | null;
  immatureCount: number;
  completedTickets: MemberTicketRef[];
  reopenedTickets: MemberTicketRef[];
  immatureTickets: MemberTicketRef[];
}

export interface QualityReport {
  bugInflow: QualityBugInflowBucket[];
  bugBacklog: QualityBugBacklogBucket[];
  unfinishedBugCount: number;
  resolvedBugInflow: QualityResolvedBugBucket[];
  resolvedBugCount: number;
  resolutionLeadTime: QualityMetricSummary;
  cycleTime: QualityMetricSummary;
  rework: QualityReworkReport;
  firstPass: QualityFirstPassReport;
  reopen: QualityReopenReport;
  historyCoverage?: FlowHistoryCoverage;
  generatedAt: string;
}

export interface WorkloadEntry {
  key: string; // assignee, priority, or project name
  count: number;
}

/** Open Task/Bug workload split for one assignee, priority, or project. */
export interface TaskBugWorkloadEntry {
  key: string;
  taskCount: number;
  bugCount: number;
  feedbackCount: number;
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
  // By type: taskCount + bugCount + feedbackCount + otherTypeCount = totalCount.
  taskCount: number;
  bugCount: number;
  feedbackCount: number;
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

export interface MemberThroughputItem {
  id: number;
  subject: string;
  type: DevWorkType | "User Story";
  eventDate: string;
  ownerAtEvent: string;
  actor: string;
}

export interface MemberReport {
  member: string;
  range: DateRange;
  flow: ReturnType<typeof import("@/core/domain/flow-report").computeFlowReport>;
  throughput: { total: number; weekly: Array<{ label: string; date: string; count: number; items: MemberThroughputItem[] }>; items: MemberThroughputItem[] };
  unavailable: { label: string; reason: string }[];
  delivery?: import("@/core/domain/delivery-report").DeliveryReport;
  quality?: MemberQualityReport;
  generatedAt: string;
}

export interface MemberQualityReport {
  firstPass: { pass: number; returned: number; n: number; passTickets: MemberTicketRef[]; returnedTickets: MemberTicketRef[] };
  rework: { returned: number; n: number; tickets: MemberTicketRef[] };
  reopen: { reopened: number; n: number; tickets: MemberTicketRef[] };
  confirmedDefect: { unavailable: true; reason: string };
  lowConfidence: boolean;
}

/** One ticket in a Team breakdown row, already sorted into the row's columns. */
export interface MemberTicketRef {
  id: number;
  subject: string;
  type: string;
  status: string;
  deadline: string | null; // Release Dev Date, or the due date when that is empty
  typeColumn: DevWorkTypeKey | "other";
  statusColumn: "open" | "pending" | "active" | "done" | "cancelled";
  overdue: boolean;
  /** When the event that put the ticket in this list happened (e.g. created, completed); ISO time. Only event-based lists set it. */
  eventAt?: string;
}

export interface WorkloadAgingMember {
  key: string;
  underSeven: number;
  sevenToFourteen: number;
  fourteenOrMore: number;
  overdueCount: number;
  agingTickets: MemberTicketRef[];
  overdueTickets: MemberTicketRef[];
}

export type PriorityDeadlineBucket = "overdue" | "dueWithinSevenDays" | "later" | "noDeadline";

export interface PriorityLoadRow {
  priority: string;
  type: string;
  deadlineBucket: PriorityDeadlineBucket;
  count: number;
  tickets: MemberTicketRef[];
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

export interface LeadTimeExclusions { estimatedCompletion: number; negativeDuration: number; }
export interface CycleTimeExclusions { noObservedStart: number; estimatedCompletion: number; negativeDuration: number; }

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
  leadTime: CycleTimePoint[];
  /** Completed Task/Bug in range left out of lead time (decision D6). */
  leadTimeExclusions?: LeadTimeExclusions;
  cycleTime: CycleTimePoint[];
  cycleTimeExcludedCount: number;
  cycleTimeExclusions?: CycleTimeExclusions;
  /** Task/Bug completed in the range whose completion date is estimated (no status history). */
  completionFallbackCount: number;
  flowHistory: FlowHistoryCoverage;
  delivery?: import("@/core/domain/delivery-report").DeliveryReport;
  generatedAt: string;
}

/** Cache key and request parameters for the compact Project Manager report. */
export interface ProjectManagerReportQuery {
  projectId: number;
  range: DateRange;
}

export interface DailyReportTicket {
  id: number;
  subject: string;
  type: string;
  status: string;
  assignee: string;
  deadline: string | null;
  actor?: import("@/core/domain/identity").PrincipalRef;
  deadlineEvidence?: "history" | "current-only" | "uncertain";
  statusAtPreviousStart?: string;
  statusAtStart?: string;
  stage?: string;
  daysInStage?: number;
}

export interface DailyReportKpi {
  label: string;
  value: number | null;
  unavailableReason?: string;
  population: string;
  asOf: string;
  tickets: DailyReportTicket[];
  eventCount?: number;
  notCovered?: number;
}

export interface DailyReport {
  selectedDate: string;
  nextDate: string;
  isHistoricalSnapshot: boolean;
  kpis: {
    createdToday: DailyReportKpi;
    remainingDevelopment: DailyReportKpi;
    remainingMappedWork: DailyReportKpi;
    dueToday: DailyReportKpi;
    dueTomorrow: DailyReportKpi;
    developmentOverdue: DailyReportKpi;
    acceptedToday: DailyReportKpi;
    startedToday: DailyReportKpi;
    devHandoffsToday: DailyReportKpi;
    returnedToday: DailyReportKpi;
    reopenedToday: DailyReportKpi;
  };
  exceptions: {
    dueToday: DailyReportTicket[];
    dueTomorrow: DailyReportTicket[];
    overdue: DailyReportTicket[];
    newlyOverdue: DailyReportTicket[];
    noStatusMovement: DailyReportTicket[];
    newlyOverdueNotCovered: number;
    noStatusMovementNotCovered: number;
  };
  generatedAt: string;
  historyCoverage?: FlowHistoryCoverage;
  timeline: import("@/core/domain/daily-events").DailyTimelineEvent[];
  members?: OpenProjectProjectMember[];
  sevenDay: DailySevenDay[];
  notCoveredBreakdown?: Record<string, number>;
}

export interface DailySevenDay {
  date: string;
  startedToday: number;
  devHandoffsToday: number;
  returnedToday: number;
  reopenedToday: number;
  newlyOverdue: number;
  noStatusMovement: number;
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
