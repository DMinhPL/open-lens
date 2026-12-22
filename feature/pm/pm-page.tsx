"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePmReportStream } from "@/feature/pm/use-pm-report-stream";
import { useFilters } from "@/core/filters-context";
import { StatCard } from "@/feature/dashboard/components/stat-card";
import { MemberBreakdownTable } from "@/feature/pm/components/member-breakdown-table";
import {
  MemberTicketsDialog,
  WORKLOAD_DIALOG_DESCRIPTION,
  workloadSegmentSelection,
  type MemberTicketsSelection,
} from "@/feature/pm/components/member-tickets-dialog";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, CheckCircle2, CircleDot, LoaderCircle, Users } from "lucide-react";
import { formatDateRangeLabel, getTrendGranularity } from "@/core/domain/date-range";
import type { TrendGranularity } from "@/core/domain/types";
import { completionFallbackLabel, flowHistoryCoverageLabel } from "@/core/domain/coverage-label";

const WorkloadChart = dynamic(
  () => import("@/components/dashboard/workload-chart").then((module) => module.WorkloadChart),
  { loading: () => <Skeleton className="h-64 w-full" />, ssr: false },
);
const StatusDonut = dynamic(
  () => import("@/feature/dashboard/components/status-donut").then((module) => module.StatusDonut),
  { loading: () => <Skeleton className="h-80 w-full" />, ssr: false },
);
const TypeDonut = dynamic(
  () => import("@/feature/dashboard/components/type-donut").then((module) => module.TypeDonut),
  { loading: () => <Skeleton className="h-80 w-full" />, ssr: false },
);
const TrendChart = dynamic(
  () => import("@/feature/dashboard/components/trend-chart").then((module) => module.TrendChart),
  { loading: () => <Skeleton className="h-80 w-full" />, ssr: false },
);
const BurnupChart = dynamic(
  () => import("@/feature/dashboard/components/burnup-chart").then((module) => module.BurnupChart),
  { loading: () => <Skeleton className="h-80 w-full" />, ssr: false },
);
const CfdChart = dynamic(
  () => import("@/feature/dashboard/components/cfd-chart").then((module) => module.CfdChart),
  { loading: () => <Skeleton className="h-80 w-full" />, ssr: false },
);
const ThroughputChart = dynamic(
  () =>
    import("@/feature/dashboard/components/throughput-chart").then(
      (module) => module.ThroughputChart,
    ),
  { loading: () => <Skeleton className="h-80 w-full" />, ssr: false },
);
const CycleTimeChart = dynamic(
  () =>
    import("@/feature/dashboard/components/cycle-time-chart").then(
      (module) => module.CycleTimeChart,
    ),
  { loading: () => <Skeleton className="h-80 w-full" />, ssr: false },
);

const TREND_TITLES: Record<TrendGranularity, string> = {
  week: "Completed per week",
  month: "Completed per month",
  quarter: "Completed per quarter",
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
  } = usePmReportStream(hasValidProject ? { projectId, range: dateRange } : null);
  const projectName = projects.find((candidate) => candidate.id === projectId)?.name ?? "Selected project";
  const loading = !report && isLoading;
  // True once we have a partial report but the stream hasn't finished delivering every page yet.
  const streaming = Boolean(report) && !isComplete && !error;
  const statusActive = loading || streaming;
  const historyCoverage = flowHistoryCoverageLabel(report?.flowHistory, { loading: streaming });
  const completionCoverage = completionFallbackLabel(report?.completionFallbackCount ?? 0);
  const [isStatusVisible, setIsStatusVisible] = useState(statusActive);
  const [workloadSelection, setWorkloadSelection] = useState<MemberTicketsSelection | null>(null);

  useEffect(() => {
    if (statusActive) {
      const timeoutId = window.setTimeout(() => setIsStatusVisible(true), 0);
      return () => window.clearTimeout(timeoutId);
    }
    if (!isStatusVisible) return;

    const timeoutId = window.setTimeout(() => setIsStatusVisible(false), 200);
    return () => window.clearTimeout(timeoutId);
  }, [isStatusVisible, statusActive]);

  if (!hasValidProject) {
    return (
      <Card className="pm-page__project-selection">
        <CardHeader className="pm-page__project-selection-header">
          <CardTitle className="pm-page__project-selection-title text-sm font-medium">Team overview</CardTitle>
        </CardHeader>
        <CardContent className="pm-page__project-selection-content text-sm text-muted-foreground">
          Select a specific project from the top bar to view its team&apos;s aggregated tasks and bugs.
        </CardContent>
      </Card>
    );
  }

  if (error && !report) {
    return <p className="pm-page__error pm-page__error--initial text-sm text-destructive">Failed to load data: {error}</p>;
  }

  return (
    <div className="pm-page relative flex flex-col gap-6" aria-busy={loading || streaming}>
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={`pm-page__status fixed right-0 top-20 z-50 flex max-w-sm items-center gap-3 rounded-bl-2xl rounded-tl-2xl border border-primary/30 bg-background px-4 py-3 text-sm font-medium text-foreground shadow-lg ${statusActive ? "animate-in slide-in-from-right-5 fade-in-0 duration-200" : "animate-out slide-out-to-right-5 fade-out-0 duration-200"}`}
        >
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Loading report for {rangeLabel}…
        </div>
      ) : streaming || isStatusVisible ? (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={`pm-page__status fixed right-0 top-20 z-50 flex max-w-sm items-center gap-3 rounded-bl-2xl rounded-tl-2xl border border-primary/30 bg-background px-4 py-3 text-sm font-medium text-foreground shadow-lg ${statusActive ? "animate-in slide-in-from-right-5 fade-in-0 duration-200" : "animate-out slide-out-to-right-5 fade-out-0 duration-200"}`}
        >
          <LoaderCircle className="size-5 shrink-0 animate-spin text-primary" aria-hidden="true" />
          <div className="pm-page__status-content">
            <span className="pm-page__status-title shrink-0">Updating project report</span>
            <p className="pm-page__status-progress">Loading… {receivedCount.toLocaleString()} {totalCount > 0 ? ` of ${totalCount.toLocaleString()}` : ""} work packages</p>
          </div>
        </div>
      ) : null}
      {error && report ? (
        <p className="pm-page__error pm-page__error--refresh text-sm text-destructive">Refresh failed; showing partial/cached report: {error}</p>
      ) : null}

      <section className="pm-page__overview grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Project overview">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="pm-page__overview-skeleton h-24" />)
        ) : (
          <>
            <StatCard className="pm-page__stat pm-page__stat--team-members" title="Team members" value={report?.overview.memberCount ?? 0} icon={Users} />
            <StatCard className="pm-page__stat pm-page__stat--open-tickets" title="Open tickets" value={report?.overview.openCount ?? 0} icon={CircleDot} />
            <StatCard
              title="Overdue tickets"
              value={report?.overview.overdueCount ?? 0}
              icon={AlertTriangle}
              className={`pm-page__stat pm-page__stat--overdue ${((report?.overview.overdueCount ?? 0) > 0) ? "border-amber-300 dark:border-amber-800" : ""}`}
            />
            <StatCard
              title="Completion rate"
              value={report?.overview.completionRate == null ? "—" : `${report.overview.completionRate}%`}
              icon={CheckCircle2}
              className="pm-page__stat pm-page__stat--completion-rate"
            />
          </>
        )}
      </section>
      <Card aria-label="Team delivery reliability"><CardHeader><CardTitle className="text-sm">Team delivery reliability</CardTitle></CardHeader><CardContent className="grid gap-1 text-sm"><p>Baseline on-time: {report?.delivery?.baseline.unavailable ? "unavailable" : `${report?.delivery?.baseline.onTime ?? 0} / ${report?.delivery?.baseline.n ?? 0}`}</p><p>On-time vs current deadline (proxy): {report?.delivery?.proxy.unavailable ? "unavailable" : `${report?.delivery?.proxy.onTime ?? 0} / ${report?.delivery?.proxy.n ?? 0}`}</p><p>No deadline excluded: {report?.delivery?.noDeadlineExcluded ?? "-"}</p><p>Slipped items: {report?.delivery?.slippage.slippedItems ?? "-"}; median slip: {report?.delivery?.slippage.medianSlipDays ?? "-"} days</p><p className="text-xs text-muted-foreground">Overdue open work is reported separately: {report?.delivery?.overdueOpen ?? "-"}</p></CardContent></Card>

      <Card className="pm-page__workload">
        <CardHeader className="pm-page__section-header pm-page__workload-header">
          <CardTitle className="pm-page__section-title pm-page__workload-title text-sm font-medium">
            Open Task and Bug workload for {projectName} by assignee
          </CardTitle>
          <CardAction className="pm-page__section-action pm-page__workload-action">
            <ChartHelpDialog
              title="Task and Bug workload by assignee"
              description="Compares the unfinished Task and Bug work assigned to each project member."
            >
              <p className="pm-page__workload-help text-sm text-muted-foreground">
                Each horizontal bar represents an assignee. Its Task and Bug segments count tickets
                not yet finished by development: Open, Pending or In Progress. QC (Resolved, In
                Reviewed) and finished work are excluded. Longer bars indicate heavier workload, but
                do not account for ticket size or complexity. Current snapshot: the date range does
                not change this chart. Select a Task or Bug segment to list its tickets.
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
          {loading ? <Skeleton className="pm-page__breakdown-skeleton h-80 w-full" /> : <StatusDonut data={report?.statusBreakdown ?? []} />}
        </div>
        <div className="pm-page__breakdown pm-page__breakdown--type">
          {loading ? <Skeleton className="pm-page__breakdown-skeleton h-80 w-full" /> : <TypeDonut data={report?.typeBreakdown ?? []} />}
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
            <BurnupChart title={`Task & Bug burnup (${rangeLabel})`} data={report?.burnup ?? []} coverage={historyCoverage} />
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
              title={`Task & Bug lead time (${rangeLabel})`}
              data={report?.leadTime ?? []}
              coverage={completionCoverage ?? undefined}
              metric="lead"
            />
          )}
        </div>
      </section>
      <section className="pm-page__delivery-metrics grid gap-4 lg:grid-cols-2" aria-label="Cycle time">
        <CycleTimeChart title={`Task & Bug cycle time (${rangeLabel})`} data={report?.cycleTime ?? []} coverage={historyCoverage} metric="cycle" excludedCount={report?.cycleTimeExcludedCount ?? 0} />
      </section>

      <section className="pm-page__member-breakdown" aria-label="Team breakdown">
        <MemberBreakdownTable members={report?.memberStats ?? []} loading={loading} asOf={report?.generatedAt} />
      </section>
    </div>
  );
}
