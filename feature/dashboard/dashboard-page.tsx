"use client";

import { useMemo, type KeyboardEvent } from "react";
import { useFilters } from "@/core/filters-context";
import { useAppSelector } from "@/core/store/hooks";
import { getStatusNames } from "@/core/colors/status-colors";
import {
  computeTrend,
  computeStatusBreakdown,
  computeTypeBreakdown,
  computeDailyTypeTrend,
  computeTypeThroughput,
  computeBurnup,
  computeCumulativeFlow,
  countStuckTickets,
  countCompletedSince,
} from "@/core/domain/stats";
import { StatCard } from "@/feature/dashboard/components/stat-card";
import { TrendChart } from "@/feature/dashboard/components/trend-chart";
import { BurnupChart } from "@/feature/dashboard/components/burnup-chart";
import { CfdChart } from "@/feature/dashboard/components/cfd-chart";
import { StatusDonut } from "@/feature/dashboard/components/status-donut";
import { TypeDonut } from "@/feature/dashboard/components/type-donut";
import { DailyTypeTrendChart } from "@/feature/dashboard/components/daily-type-trend-chart";
import { TypeThroughputChart } from "@/feature/dashboard/components/type-throughput-chart";
import { StuckTicketsList } from "@/feature/dashboard/components/stuck-tickets-list";
import { StatusBadge, PriorityBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, CheckCircle2, CircleDot, ListTodo, Timer } from "lucide-react";
import {
  matchesProject,
  getReleaseDevUrgency,
  getReleaseDevRowClassName,
  getReleaseDevCellClassName,
  getReleaseDevUrgencyLabel,
} from "@/core/domain/work-package-filters";
import { formatDateDDMMYYYY, cn } from "@/core/utils";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { formatDateRangeLabel, getTrendGranularity, isWithinDateRange } from "@/core/domain/date-range";
import type { TrendGranularity } from "@/core/domain/types";
import { addLocalDays, startOfLocalDay } from "@/core/domain/local-time";
import type { CoverageLabel } from "@/core/domain/coverage-label";

const ESTIMATED_COVERAGE: CoverageLabel = {
  label: "Estimated — current status, no status history",
  tone: "estimated",
};

function daysAgo(n: number) {
  return addLocalDays(startOfLocalDay(new Date()), -n);
}

function monthsAgo(n: number) {
  const d = startOfLocalDay(new Date());
  d.setUTCMonth(d.getUTCMonth() - n);
  return d;
}

const TREND_TITLES: Record<TrendGranularity, string> = {
  week: "Completed per week",
  month: "Completed per month",
  quarter: "Completed per quarter",
};

export default function DashboardPage() {
  const { allWorkPackages, workPackages, loading, error, dateRange, project } = useFilters();
  const { settings } = useOpSettings();
  const statuses = useAppSelector((state) => state.common.statuses);

  const completedThisWeek = useMemo(() => countCompletedSince(workPackages ?? [], daysAgo(7)), [workPackages]);
  const completedThisMonth = useMemo(() => countCompletedSince(workPackages ?? [], monthsAgo(1)), [workPackages]);
  const completedThisQuarter = useMemo(() => countCompletedSince(workPackages ?? [], monthsAgo(3)), [workPackages]);
  const openCount = useMemo(
    () => (workPackages ?? []).filter((wp) => (wp.statusLabel ?? wp.status) === "Open").length,
    [workPackages],
  );
  const trend = useMemo(() => computeTrend(workPackages, dateRange), [workPackages, dateRange]);

  const statusBreakdown = useMemo(
    () => computeStatusBreakdown(workPackages, getStatusNames(statuses)),
    [workPackages, statuses],
  );

  const typeBreakdown = useMemo(() => computeTypeBreakdown(workPackages), [workPackages]);
  const dailyTypeTrend = useMemo(() => computeDailyTypeTrend(workPackages), [workPackages]);
  const typeThroughput = useMemo(
    () => computeTypeThroughput(workPackages, dateRange),
    [workPackages, dateRange],
  );
  const stuckTickets = useMemo(() => countStuckTickets(workPackages), [workPackages]);
  const burnup = useMemo(() => computeBurnup(workPackages, dateRange), [workPackages, dateRange]);
  const cfd = useMemo(() => computeCumulativeFlow(workPackages, dateRange), [workPackages, dateRange]);

  const recentList = useMemo(
    () =>
      allWorkPackages
        .filter((workPackage) => matchesProject(workPackage, project))
        .filter((workPackage) => isWithinDateRange(workPackage.createdAt, dateRange))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 7),
    [allWorkPackages, project, dateRange],
  );

  function navigateToTicket(ticketId: number) {
    window.open(getWorkPackageUrl(settings?.instanceUrl, ticketId), "_blank", "noopener,noreferrer");
  }

  function handleTicketRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, ticketId: number) {
    if (event.key !== "Enter" && event.key !== " ") return;

    event.preventDefault();
    navigateToTicket(ticketId);
  }

  const rangeLabel = formatDateRangeLabel(dateRange);
  const trendTitle = TREND_TITLES[getTrendGranularity(dateRange)];
  const throughputTitle = `Created vs completed by type (${rangeLabel})`;
  const burnupTitle = `Task & Bug burnup (${rangeLabel})`;
  const cfdTitle = `Cumulative flow (${rangeLabel})`;

  if (error) {
    return <p className="dashboard-page__error text-sm text-destructive">Failed to load data: {error}</p>;
  }

  return (
    <div className="dashboard-container dashboard-page flex flex-col gap-6">
      {/* Summary Cards */}
      <div className="dashboard-page__stats grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="dashboard-page__stat-skeleton h-24" />)
        ) : (
          <>
            <StatCard title="Completed this week" value={completedThisWeek} icon={CheckCircle2} />
            <StatCard title="Completed this month" value={completedThisMonth} icon={CheckCircle2} />
            <StatCard title="Completed this quarter" value={completedThisQuarter} icon={Timer} />
            <StatCard title="Open tickets" value={openCount} icon={CircleDot} />
            <StatCard
              title="Stuck tickets"
              value={stuckTickets.length}
              icon={AlertTriangle}
              className={stuckTickets.length > 0 ? "stat-card--stuck border-amber-300 dark:border-amber-800" : undefined}
            />
          </>
        )}
      </div>

      {/* Trend & Status Overview */}
      <div className="dashboard-page__trend grid gap-4 lg:grid-cols-3">
        <div className="dashboard-page__chart lg:col-span-2">
          {loading ? <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" /> : <TrendChart title={trendTitle} data={trend} coverage={ESTIMATED_COVERAGE} />}
        </div>
        <div className="dashboard-page__chart">{loading ? <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" /> : <StatusDonut data={statusBreakdown} />}</div>
      </div>

      {/* Burnup & Cumulative Flow */}
      <div className="dashboard-page__delivery grid gap-4 lg:grid-cols-2">
        <div className="dashboard-page__chart">
          {loading ? <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" /> : <BurnupChart title={burnupTitle} data={burnup} coverage={ESTIMATED_COVERAGE} />}
        </div>
        <div className="dashboard-page__chart">{loading ? <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" /> : <CfdChart title={cfdTitle} data={cfd} coverage={ESTIMATED_COVERAGE} />}</div>
      </div>

      {/* Type Distribution & Daily Trend */}
      <div className="dashboard-page__types grid gap-4 lg:grid-cols-3">
        <div className="dashboard-page__chart">{loading ? <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" /> : <TypeDonut data={typeBreakdown} />}</div>
        <div className="dashboard-page__chart lg:col-span-2">
          {loading ? <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" /> : <DailyTypeTrendChart data={dailyTypeTrend} />}
        </div>
      </div>

      {/* Throughput & Stuck Tickets */}
      <div className="dashboard-page__throughput grid gap-4 lg:grid-cols-3">
        <div className="dashboard-page__chart lg:col-span-2">
          {loading ? (
            <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" />
          ) : (
            <TypeThroughputChart title={throughputTitle} data={typeThroughput} coverage={ESTIMATED_COVERAGE} />
          )}
        </div>
        <div className="dashboard-page__chart">
          {loading ? (
            <Skeleton className="dashboard-page__chart-skeleton h-80 w-full" />
          ) : (
            <StuckTicketsList tickets={stuckTickets} onSelect={navigateToTicket} />
          )}
        </div>
      </div>

      {/* Recent Tickets */}
      <div className="dashboard-page__recent-tickets rounded-lg border recent-tickets-container">
        <div className="dashboard-page__recent-header flex items-center gap-2 border-b px-4 py-3">
          <ListTodo className="dashboard-page__recent-icon size-4 text-muted-foreground" />
          <h2 className="dashboard-page__recent-title text-sm font-medium">My recent tickets</h2>
        </div>
        {loading ? (
          <div className="dashboard-page__recent-loading space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="dashboard-page__row-skeleton h-10 w-full" />
            ))}
          </div>
        ) : (
          <Table className="dashboard-page__recent-table">
            <TableHeader className="dashboard-page__recent-head">
              <TableRow className="dashboard-page__recent-head-row">
                <TableHead className="dashboard-page__column">Subject</TableHead>
                <TableHead className="dashboard-page__column">Status</TableHead>
                <TableHead className="dashboard-page__column">Priority</TableHead>
                <TableHead className="dashboard-page__column">Project</TableHead>
                <TableHead className="dashboard-page__column">Assignee</TableHead>
                <TableHead className="dashboard-page__column text-right">Release Dev</TableHead>
                <TableHead className="dashboard-page__column text-right">Due Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="dashboard-page__recent-body">
              {recentList.length === 0 ? (
                <TableRow className="dashboard-page__empty-row">
                  <TableCell colSpan={6} className="dashboard-page__empty-state text-center text-muted-foreground">
                    No recent tickets assigned to you.
                  </TableCell>
                </TableRow>
              ) : (
                recentList.map((wp) => {
                  const releaseDevUrgency = getReleaseDevUrgency(wp);

                  return (
                    <TableRow
                      key={wp.id}
                      role="link"
                      tabIndex={0}
                      aria-label={`Open ticket ${wp.subject} in OpenProject${getReleaseDevUrgencyLabel(releaseDevUrgency)}`}
                      className={cn(
                        "dashboard-page__ticket-row cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        getReleaseDevRowClassName(releaseDevUrgency),
                      )}
                      onClick={() => navigateToTicket(wp.id)}
                      onKeyDown={(event) => handleTicketRowKeyDown(event, wp.id)}
                    >
                      <TableCell className="dashboard-page__cell dashboard-page__cell--subject font-medium">{wp.subject}</TableCell>
                      <TableCell className="dashboard-page__cell dashboard-page__cell--status">
                        <StatusBadge status={wp.statusLabel ?? wp.status} />
                      </TableCell>
                      <TableCell className="dashboard-page__cell dashboard-page__cell--priority">
                        <PriorityBadge priority={wp.priority} />
                      </TableCell>
                      <TableCell className="dashboard-page__cell dashboard-page__cell--project text-muted-foreground">{wp.project}</TableCell>
                      <TableCell className="dashboard-page__cell dashboard-page__cell--assignee text-muted-foreground">{wp.assignee}</TableCell>
                      <TableCell
                        className={cn(
                          "dashboard-page__cell dashboard-page__cell--release-dev text-right text-muted-foreground",
                          getReleaseDevCellClassName(releaseDevUrgency),
                        )}
                      >
                        {formatDateDDMMYYYY(wp.customField25)}
                      </TableCell>
                      <TableCell className="dashboard-page__cell dashboard-page__cell--due-date text-right text-muted-foreground">
                        {formatDateDDMMYYYY(wp.dueDate)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
