"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { usePmReportStream } from "@/feature/pm/use-pm-report-stream";
import { useFilters } from "@/core/filters-context";
import { StatCard } from "@/components/dashboard/stat-card";
import { MemberBreakdownTable } from "@/feature/pm/components/member-breakdown-table";
import {
  MemberTicketsDialog,
  WORKLOAD_DIALOG_DESCRIPTION,
  workloadSegmentSelection,
  type MemberTicketsSelection,
} from "@/feature/pm/components/member-tickets-dialog";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ReportNotice } from "@/feature/pm/components/report-notices";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, CheckCircle2, CircleDot, Users } from "lucide-react";
import { formatDateRangeLabel, getTrendGranularity } from "@/core/domain/date-range";
import type { ProjectOverviewStats, TrendGranularity } from "@/core/domain/types";
import { formatDeliveryRate } from "@/core/domain/delivery-report";
import { completionFallbackLabel, flowHistoryCoverageLabel } from "@/core/domain/coverage-label";
import { StreamStatus } from "@/components/streaming/stream-status";

const WorkloadChart = dynamic(
  () => import("@/components/dashboard/workload-chart").then((module) => module.WorkloadChart),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-64 w-full" />, ssr: false },
);
const StatusDonut = dynamic(
  () => import("@/components/dashboard/status-donut").then((module) => module.StatusDonut),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-80 w-full" />, ssr: false },
);
const TypeDonut = dynamic(
  () => import("@/components/dashboard/type-donut").then((module) => module.TypeDonut),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-80 w-full" />, ssr: false },
);
const TrendChart = dynamic(
  () => import("@/components/dashboard/trend-chart").then((module) => module.TrendChart),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-80 w-full" />, ssr: false },
);
const BurnupChart = dynamic(
  () => import("@/components/dashboard/burnup-chart").then((module) => module.BurnupChart),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-80 w-full" />, ssr: false },
);
const CfdChart = dynamic(
  () => import("@/components/dashboard/cfd-chart").then((module) => module.CfdChart),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-80 w-full" />, ssr: false },
);
const ThroughputChart = dynamic(
  () =>
    import("@/feature/pm/components/throughput-chart").then(
      (module) => module.ThroughputChart,
    ),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-80 w-full" />, ssr: false },
);
const CycleTimeChart = dynamic(
  () =>
    import("@/feature/pm/components/cycle-time-chart").then(
      (module) => module.CycleTimeChart,
    ),
  { loading: () => <Skeleton className="pm-page__chart-skeleton h-80 w-full" />, ssr: false },
);

/** Numerator and denominator behind the Completion rate card. */
function completionRateDescription(overview: ProjectOverviewStats | undefined): string | undefined {
  if (!overview) return undefined;
  const eligible = overview.totalCount - overview.cancelledCount;
  return eligible === 0
    ? "No tickets outside Cancelled yet"
    : `${overview.doneCount} done / ${eligible} tickets (${overview.cancelledCount} cancelled excluded)`;
}

const TREND_TITLES: Record<TrendGranularity, string> = {
  week: "Completed per week — all work packages",
  month: "Completed per month — all work packages",
  quarter: "Completed per quarter — all work packages",
};

/** Project Manager mode backed by a compact, server-computed report. */
export default function PmPage() {
  const { project, projects, dateRange } = useFilters();
  const rangeLabel = formatDateRangeLabel(dateRange);
  const projectId = project === "all" ? null : Number(project);
  const hasValidProject = projectId !== null && Number.isSafeInteger(projectId) && projectId > 0;
  const {
    report,
    receivedCount,
    totalCount,
    isComplete,
    isLoading,
    error,
    lastUpdated,
    refresh,
  } = usePmReportStream(hasValidProject ? { projectId, range: dateRange } : null);
  const projectName = projects.find((candidate) => candidate.id === projectId)?.name ?? "Selected project";
  const loading = !report && isLoading;
  // True once we have a partial report but the stream hasn't finished delivering every page yet.
  const streaming = Boolean(report) && !isComplete && !error;
  const historyCoverage = flowHistoryCoverageLabel(report?.flowHistory, { loading: streaming });
  const completionCoverage = completionFallbackLabel(report?.completionFallbackCount ?? 0);
  const [workloadSelection, setWorkloadSelection] = useState<MemberTicketsSelection | null>(null);

  if (!hasValidProject) {
    return (
      <ReportNotice title="Team overview" className="pm-page__project-selection">
        Select a specific project from the top bar to view its team&apos;s aggregated tasks, bugs and feedback.
      </ReportNotice>
    );
  }

  if (error && !report) return <StreamStatus pageClassName="pm-page__status" errorClassName="pm-page__" report={report} receivedCount={receivedCount} totalCount={totalCount} isComplete={isComplete} isLoading={isLoading} error={error} lastUpdated={lastUpdated} refresh={refresh} initialErrorLabel="Failed to load data" />;

  return (
    <div className="pm-page relative flex flex-col gap-6" aria-busy={loading || streaming}>
      <StreamStatus pageClassName="pm-page__status" rangeLabel={rangeLabel} report={report} receivedCount={receivedCount} totalCount={totalCount} isComplete={isComplete} isLoading={isLoading} error={error} lastUpdated={lastUpdated} refresh={refresh} updatingLabel="Updating project report" />

      <section className="pm-page__overview grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Project overview">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="pm-page__overview-skeleton h-24" />)
        ) : (
          <>
            <StatCard className="pm-page__stat pm-page__stat--team-members" title="Team members" value={report?.overview.memberCount ?? 0} icon={Users} description="Project roster in OpenProject, not active contributors" />
            <StatCard className="pm-page__stat pm-page__stat--open-tickets" title="Open tickets" value={report?.overview.openCount ?? 0} icon={CircleDot} description="Status exactly Open, all ticket types" />
            <StatCard
              title="Overdue tickets"
              value={report?.overview.overdueCount ?? 0}
              icon={AlertTriangle}
              description="Development overdue: Open, Pending or In Progress past its deadline, all types"
              className={`pm-page__stat pm-page__stat--overdue ${((report?.overview.overdueCount ?? 0) > 0) ? "border-amber-300 dark:border-amber-800" : ""}`}
            />
            <StatCard
              title="Completion rate"
              value={report?.overview.completionRate == null ? "N/A" : `${report.overview.completionRate}%`}
              icon={CheckCircle2}
              description={completionRateDescription(report?.overview)}
              className="pm-page__stat pm-page__stat--completion-rate"
            />
          </>
        )}
      </section>
      <Card className="pm-page__delivery-reliability" aria-label="Team delivery reliability">
        <CardHeader className="pm-page__section-header pm-page__delivery-reliability-header">
          <CardTitle className="pm-page__section-title pm-page__delivery-reliability-title text-sm">Team delivery reliability</CardTitle>
          <CardAction className="pm-page__section-action pm-page__delivery-reliability-action">
            <ChartHelpDialog
              title="Team delivery reliability"
              description={`How often the team finished development by the deadline, for Tasks, Bugs and Feedback completed in ${rangeLabel}.`}
            >
              <div className="pm-page__delivery-reliability-help space-y-3 text-sm text-muted-foreground">
                <p className="pm-page__delivery-reliability-help-intro">
                  A Task counts as completed when it first reaches Developed or Done in the selected range; a Bug when it
                  first reaches Resolved. The deadline is the Release Dev Date, or the due date when that is empty. A
                  ticket is on time when it is completed on or before the end of its deadline day.
                </p>
                <ul className="pm-page__delivery-reliability-help-list list-disc space-y-2 pl-5">
                  <li className="pm-page__delivery-reliability-help-item">
                    <span className="pm-page__delivery-reliability-help-term font-medium text-foreground">Baseline on-time:</span>{" "}
                    on-time / completed tickets (with the percentage), measured against the <em>original</em> deadline: the one
                    in force when the ticket first moved to In Progress, reconstructed from its deadline-change history.
                    A ticket that had no deadline at that moment, or whose deadline history is uncertain, is not in this
                    group. &quot;N/A&quot; means no completed ticket qualified.
                  </li>
                  <li className="pm-page__delivery-reliability-help-item">
                    <span className="pm-page__delivery-reliability-help-term font-medium text-foreground">On-time vs current deadline (proxy):</span>{" "}
                    the same ratio, measured against today&apos;s deadline, for completed tickets that have no baseline: never
                    seen In Progress, no deadline yet when work started, or uncertain deadline history. It is a separate group of
                    tickets, not a second view of the baseline ones, so the two rates are not added together. It reads
                    more favourably when deadlines were pushed back before completion.
                  </li>
                  <li className="pm-page__delivery-reliability-help-item">
                    <span className="pm-page__delivery-reliability-help-term font-medium text-foreground">No deadline excluded:</span>{" "}
                    completed tickets left out of both rates because they never had a Release Dev Date or due date.
                  </li>
                  <li className="pm-page__delivery-reliability-help-item">
                    <span className="pm-page__delivery-reliability-help-term font-medium text-foreground">Slipped items:</span>{" "}
                    completed tickets whose current deadline is later than the deadline in force when work started, i.e. the
                    deadline was moved out by at least one day. Deadlines moved earlier are not counted. This measures
                    deadline movement, not how late the work was finished.
                  </li>
                  <li className="pm-page__delivery-reliability-help-item">
                    <span className="pm-page__delivery-reliability-help-term font-medium text-foreground">Median slip:</span>{" "}
                    the middle number of calendar days those deadlines were moved, over slipped items only (with an even
                    count, the lower of the two middle values). &quot;N/A&quot; means nothing slipped.
                  </li>
                  <li className="pm-page__delivery-reliability-help-item">
                    <span className="pm-page__delivery-reliability-help-term font-medium text-foreground">Development overdue — Tasks &amp; Bugs:</span>{" "}
                    Tasks, Bugs and Feedback in Open, Pending or In Progress whose deadline was before today. It is the Overdue
                    tickets card&apos;s rule restricted to Tasks, Bugs and Feedback, so the card is higher when User Stories are
                    overdue. Tickets in QC, finished or cancelled are never overdue. It is a current snapshot, unaffected
                    by the date range, and kept out of the rates above because the work is not finished.
                  </li>
                </ul>
              </div>
            </ChartHelpDialog>
          </CardAction>
        </CardHeader>
        <CardContent className="pm-page__section-content pm-page__delivery-reliability-content grid gap-1 text-sm">
          <p className="pm-page__delivery-reliability-metric pm-page__delivery-reliability-metric--baseline">
            Baseline on-time: <span className="font-number">{formatDeliveryRate(report?.delivery?.baseline)}</span>
          </p>
          <p className="pm-page__delivery-reliability-metric pm-page__delivery-reliability-metric--proxy">
            On-time vs current deadline (proxy): <span className="font-number">{formatDeliveryRate(report?.delivery?.proxy)}</span>
          </p>
          <p className="pm-page__delivery-reliability-metric pm-page__delivery-reliability-metric--no-deadline">
            No deadline excluded: <span className="font-number">{report?.delivery?.noDeadlineExcluded ?? "-"}</span>
          </p>
          <p className="pm-page__delivery-reliability-metric pm-page__delivery-reliability-metric--slippage">
            Slipped items: <span className="font-number">{report?.delivery?.slippage.slippedItems ?? "-"}</span>; median slip: <span className="font-number">{report?.delivery ? (report.delivery.slippage.medianSlipDays == null ? "N/A" : `${report.delivery.slippage.medianSlipDays} days`) : "-"}</span>
          </p>
          <p className="pm-page__delivery-reliability-note text-xs text-muted-foreground">
            Development overdue — Tasks &amp; Bugs (not part of the rates above): <span className="font-number">{report?.delivery?.overdueOpen ?? "-"}</span>
          </p>
        </CardContent>
      </Card>

      <Card className="pm-page__workload">
        <CardHeader className="pm-page__section-header pm-page__workload-header">
          <CardTitle className="pm-page__section-title pm-page__workload-title text-sm font-medium">
            Unfinished Task, Bug and Feedback development work for {projectName} by assignee
          </CardTitle>
          <CardAction className="pm-page__section-action pm-page__workload-action">
            <ChartHelpDialog
              title="Task, Bug and Feedback workload by assignee"
              description="Compares the unfinished Task, Bug and Feedback work assigned to each project member."
            >
              <p className="pm-page__workload-help text-sm text-muted-foreground">
                Each horizontal bar represents an assignee. Its Task, Bug and Feedback segments count tickets
                not yet finished by development: Open, Pending or In Progress. QC (Resolved, In
                Reviewed) and finished work are excluded. Longer bars indicate heavier workload, but
                do not account for ticket size or complexity. Current snapshot: the date range does
                not change this chart. Select a Task, Bug or Feedback segment to list its tickets.
              </p>
            </ChartHelpDialog>
          </CardAction>
        </CardHeader>
        <CardContent className="pm-page__section-content pm-page__workload-content">
          {loading ? (
            <Skeleton className="pm-page__workload-skeleton h-64 w-full" />
          ) : (
            <WorkloadChart
              data={report?.workload ?? []}
              onSegmentClick={(entry, segment) => setWorkloadSelection(workloadSegmentSelection(entry, segment))}
            />
          )}
          <MemberTicketsDialog
            selection={workloadSelection}
            onClose={() => setWorkloadSelection(null)}
            description={WORKLOAD_DIALOG_DESCRIPTION}
          />
        </CardContent>
      </Card>

      <section className="pm-page__breakdowns grid gap-4 lg:grid-cols-2" aria-label="Ticket breakdowns">
        <div className="pm-page__breakdown pm-page__breakdown--status">
          {loading ? <Skeleton className="pm-page__breakdown-skeleton h-80 w-full" /> : <StatusDonut data={report?.statusBreakdown ?? []} asOf={report?.generatedAt} />}
        </div>
        <div className="pm-page__breakdown pm-page__breakdown--type">
          {loading ? <Skeleton className="pm-page__breakdown-skeleton h-80 w-full" /> : <TypeDonut data={report?.typeBreakdown ?? []} asOf={report?.generatedAt} />}
        </div>
      </section>

      <section className="pm-page__trend" aria-label="Completion trend">
        {loading ? (
          <Skeleton className="pm-page__trend-skeleton h-80 w-full" />
        ) : (
          <TrendChart title={TREND_TITLES[getTrendGranularity(dateRange)]} data={report?.trend ?? []} />
        )}
      </section>

      <section className="pm-page__flow-metrics grid gap-4 lg:grid-cols-2" aria-label="Flow metrics">
        <div className="pm-page__flow-metric pm-page__flow-metric--burnup">
          {loading ? (
            <Skeleton className="pm-page__flow-metric-skeleton h-80 w-full" />
          ) : (
            <BurnupChart title={`Task, Bug & Feedback burnup (${rangeLabel})`} data={report?.burnup ?? []} coverage={historyCoverage} />
          )}
        </div>
        <div className="pm-page__flow-metric pm-page__flow-metric--cfd">
          {loading ? (
            <Skeleton className="pm-page__flow-metric-skeleton h-80 w-full" />
          ) : (
            <CfdChart title={`Cumulative flow (${rangeLabel})`} data={report?.cfd ?? []} coverage={historyCoverage} />
          )}
        </div>
      </section>

      <section className="pm-page__delivery-metrics grid gap-4 lg:grid-cols-2" aria-label="Delivery metrics">
        <div className="pm-page__delivery-metric pm-page__delivery-metric--throughput">
          {loading ? (
            <Skeleton className="pm-page__delivery-metric-skeleton h-80 w-full" />
          ) : (
            <ThroughputChart
              title={`Weekly throughput (${rangeLabel})`}
              data={report?.throughput ?? []}
              coverage={completionCoverage ?? undefined}
            />
          )}
        </div>
        <div className="pm-page__delivery-metric pm-page__delivery-metric--cycle-time">
          {loading ? (
            <Skeleton className="pm-page__delivery-metric-skeleton h-80 w-full" />
          ) : (
            <CycleTimeChart
              title={`Task, Bug & Feedback lead time (${rangeLabel})`}
              data={report?.leadTime ?? []}
              metric="lead"
              exclusions={[
                { label: "with an estimated completion date", count: report?.leadTimeExclusions?.estimatedCompletion ?? 0 },
                { label: "completed before creation", count: report?.leadTimeExclusions?.negativeDuration ?? 0 },
              ]}
            />
          )}
        </div>
      </section>
      <section className="pm-page__delivery-metrics grid gap-4 lg:grid-cols-2" aria-label="Cycle time">
        <CycleTimeChart title={`Task, Bug & Feedback cycle time (${rangeLabel})`} data={report?.cycleTime ?? []} coverage={historyCoverage} metric="cycle" excludedCount={report?.cycleTimeExcludedCount ?? 0} exclusions={report?.cycleTimeExclusions ? [
          { label: "without an observed In Progress start", count: report.cycleTimeExclusions.noObservedStart },
          { label: "with an estimated completion date", count: report.cycleTimeExclusions.estimatedCompletion },
          { label: "completed before starting", count: report.cycleTimeExclusions.negativeDuration },
        ] : undefined} />
      </section>

      <section className="pm-page__member-breakdown" aria-label="Team breakdown">
        <MemberBreakdownTable members={report?.memberStats ?? []} loading={loading} asOf={report?.generatedAt} />
      </section>
    </div>
  );
}
