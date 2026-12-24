"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useFilters } from "@/core/filters-context";
import { useGetProjectWorkloadQuery } from "@/core/api/api-slice";
import { useAppSelector } from "@/core/store/hooks";
import { computeOpenTaskBugWorkload } from "@/core/domain/workload";
import { WorkloadChart } from "@/components/dashboard/workload-chart";
import { buildAgentRoster } from "@/feature/workload/agent-roster";
import { AgentNetwork } from "@/feature/workload/components/agent-network";
import { useWorkloadReportStream } from "@/feature/workload/use-workload-report-stream";
import {
  MemberTicketsDialog,
  WORKLOAD_DIALOG_DESCRIPTION,
  workloadSegmentSelection,
  type MemberTicketsSelection,
} from "@/feature/pm/components/member-tickets-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { StreamStatus } from "@/components/streaming/stream-status";
import type { WorkloadGroupBy } from "@/core/domain/types";

type WorkloadView = "network" | "chart";

const VIEW_OPTIONS: { value: WorkloadView; label: string }[] = [
  { value: "network", label: "Network" },
  { value: "chart", label: "Chart" },
];

const HUB_SUBTITLE: Record<WorkloadGroupBy, string> = {
  assignee: "people",
  priority: "priorities",
  project: "projects",
};

const GROUP_OPTIONS: { value: WorkloadGroupBy; label: string }[] = [
  { value: "assignee", label: "Assignee" },
  { value: "priority", label: "Priority" },
  { value: "project", label: "Project" },
];

export default function WorkloadPage() {
  const { project, projects } = useFilters();
  const statuses = useAppSelector((state) => state.common.statuses);
  const [groupBy, setGroupBy] = useState<WorkloadGroupBy>("assignee");
  const [view, setView] = useState<WorkloadView>("network");
  const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);
  const projectId = project === "all" ? null : Number(project);
  const hasValidProject = projectId !== null && Number.isSafeInteger(projectId) && projectId > 0;
  const {
    data,
    isFetching: legacyLoading,
    error: queryError,
  } = useGetProjectWorkloadQuery(hasValidProject ? projectId : skipToken);
  const legacyError = queryError ? (queryError as { message?: string }).message ?? "Request failed" : null;
  const workPackages = useMemo(() => data?.workPackages ?? [], [data]);
  const members = useMemo(() => data?.members ?? [], [data]);
  const projectName = projects.find((candidate) => candidate.id === projectId)?.name ?? "Selected project";
  const {
    report: extendedReport,
    receivedCount,
    totalCount,
    isComplete,
    isLoading,
    error,
    lastUpdated,
    refresh,
  } = useWorkloadReportStream(hasValidProject ? { projectId } : null);
  const streamLoading = !extendedReport && isLoading;

  // Only Task/Bug/Feedback whose development is not finished (Open, Pending, In Progress); same rule as the PM page.
  const workload = useMemo(
    () =>
      computeOpenTaskBugWorkload(
        workPackages,
        groupBy,
        groupBy === "assignee" ? members.map((member) => member.name) : [],
        statuses,
      ),
    [workPackages, groupBy, members, statuses],
  );
  const roster = useMemo(() => buildAgentRoster(workload), [workload]);

  if (!hasValidProject) {
    return (
      <Card className="workload-page__empty">
        <CardHeader className="workload-page__empty-header">
          <CardTitle className="workload-page__empty-title text-sm font-medium">Team workload</CardTitle>
        </CardHeader>
        <CardContent className="workload-page__empty-message text-sm text-muted-foreground">
          Select a specific project from the top bar to view workload for its full team.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="workload-page relative flex flex-col gap-4" aria-busy={streamLoading || (Boolean(extendedReport) && !isComplete && !error)}>
      <StreamStatus
        pageClassName="workload-page__status"
        report={extendedReport}
        receivedCount={receivedCount}
        totalCount={totalCount}
        isComplete={isComplete}
        isLoading={isLoading}
        error={error}
        lastUpdated={lastUpdated}
        refresh={refresh}
        loadingLabel="Loading workload report"
        updatingLabel="Updating workload report"
        initialErrorLabel="Failed to load workload report"
        refreshErrorLabel="Workload report refresh failed; showing partial report"
      />
      <Card className="workload-page__card">
        <CardHeader className="workload-page__header flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle className="workload-page__title text-sm font-medium">
            Open Task, Bug and Feedback workload for {projectName} by{" "}
            {GROUP_OPTIONS.find((g) => g.value === groupBy)?.label.toLowerCase()}
          </CardTitle>
          <div className="workload-page__controls flex flex-wrap items-center gap-2">
            <Tabs className="workload-page__group-tabs" value={groupBy} onValueChange={(v) => setGroupBy(v as WorkloadGroupBy)}>
              <TabsList className="workload-page__group-list" aria-label="Group workload by">
                {GROUP_OPTIONS.map((g) => (
                  <TabsTrigger
                    key={g.value}
                    value={g.value}
                    className={`workload-page__group-tab workload-page__group-tab--${g.value}`}
                  >
                    {g.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <Tabs className="workload-page__view-tabs" value={view} onValueChange={(v) => setView(v as WorkloadView)}>
              <TabsList className="workload-page__view-list" aria-label="Workload view">
                {VIEW_OPTIONS.map((option) => (
                  <TabsTrigger
                    key={option.value}
                    value={option.value}
                    className={`workload-page__view-tab workload-page__view-tab--${option.value}`}
                  >
                    {option.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent className="workload-page__content">
          {legacyLoading ? (
            <Skeleton className="workload-page__loading h-64 w-full" />
          ) : view === "network" ? (
            <AgentNetwork
              // Remount per grouping so agents re-deploy from the hub.
              key={groupBy}
              className="workload-page__network"
              agents={roster.agents}
              totals={roster.totals}
              hubTitle={projectName}
              hubSubtitle={HUB_SUBTITLE[groupBy]}
              onSelectAgent={(agent) =>
                setSelection({
                  memberName: agent.name,
                  columnLabel: "Open tasks, bugs and feedback",
                  tickets: agent.entry.tickets ?? [],
                })
              }
            />
          ) : (
            <WorkloadChart
              data={workload}
              onSegmentClick={(entry, segment) => setSelection(workloadSegmentSelection(entry, segment))}
            />
          )}
          {legacyError ? <p className="workload-page__legacy-error mt-3 text-sm text-destructive">Failed to load legacy workload data: {legacyError}</p> : null}
          <p className="workload-page__note mt-3 text-xs text-muted-foreground">
            Tasks, Bugs and Feedback not yet finished by development (Open, Pending or In Progress). QC (Resolved, In
            Reviewed) and finished work are excluded. Current snapshot: the date range does not change this chart.
            {view === "network"
              ? "Select a person to list their tickets."
              : "Select a Task, Bug or Feedback segment to list its tickets."}
          </p>
          <MemberTicketsDialog
            selection={selection}
            onClose={() => setSelection(null)}
            description={WORKLOAD_DIALOG_DESCRIPTION}
          />
        </CardContent>
      </Card>
      {streamLoading ? (
        <Card className="workload-page__card" aria-label="Loading workload report">
          <CardContent className="workload-page__stream-loading space-y-3 pt-6">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      ) : extendedReport ? (
        <>
          {extendedReport.flow.historyCoverage && extendedReport.flow.historyCoverage.total > 0 && extendedReport.flow.historyCoverage.loaded === 0 ? (
            <Card className="workload-page__card">
              <CardContent className="workload-page__history-notice pt-6 text-sm text-muted-foreground">
                Dummy data — history unavailable; aging, overdue and historical flow values are not evidence from OpenProject.
              </CardContent>
            </Card>
          ) : null}
          <Card className="workload-page__card">
            <CardHeader className="workload-page__card-header"><CardTitle className="workload-page__card-title text-sm">Unassigned unfinished work ({extendedReport.workload.unassigned.total})</CardTitle><p className="workload-page__card-description text-xs text-muted-foreground">Committed means an effective deadline or work past Backlog/Pending (In Progress or QC). Planned backlog means no deadline and Backlog. Pending without a deadline is shown as other unassigned.</p></CardHeader>
            <CardContent className="workload-page__stat-list grid gap-2 text-sm sm:grid-cols-3">
              {[extendedReport.workload.unassigned.committed, extendedReport.workload.unassigned.plannedBacklog, extendedReport.workload.unassigned.other].map((item) => <button type="button" className="workload-page__stat rounded border p-2 text-left hover:bg-muted" key={item.key} onClick={() => setSelection({ memberName: item.key, columnLabel: item.key, tickets: item.tickets })}><span className="workload-page__stat-label font-medium">{item.key}</span><span className="workload-page__stat-value ml-2">{item.count}</span></button>)}
            </CardContent>
          </Card>
          <Card className="workload-page__card">
            <CardHeader className="workload-page__card-header"><CardTitle className="workload-page__card-title text-sm">Estimate coverage</CardTitle><p className="workload-page__card-description text-xs text-muted-foreground">{extendedReport.workload.estimateCoverage.percent === null ? "Unavailable — no eligible items have an estimate." : `${extendedReport.workload.estimateCoverage.known} / ${extendedReport.workload.estimateCoverage.eligible} eligible items (${extendedReport.workload.estimateCoverage.percent.toFixed(1)}%)`} Coverage uses leaf items only, so a parent is not counted with its estimated children.</p></CardHeader>
            <CardContent className="workload-page__card-content space-y-2 text-sm"><div className="workload-page__stat-list grid gap-2 sm:grid-cols-3">{extendedReport.workload.estimateCoverage.byType.map((item) => <div className="workload-page__stat rounded border p-2" key={item.type}><span className="workload-page__stat-label font-medium">{item.type}</span>: {item.percent === null ? "unavailable" : `${item.known}/${item.eligible} (${item.percent.toFixed(1)}%)`}</div>)}</div><p className="workload-page__remaining-effort">Remaining effort: {extendedReport.workload.remainingEffort.knownCount === 0 ? "unavailable" : `${extendedReport.workload.remainingEffort.knownHours.toFixed(1)}h known across ${extendedReport.workload.remainingEffort.knownCount} item(s)`}. Proxy values use estimate minus spent only when spent is below estimate; exhausted estimates remain unknown.</p></CardContent>
          </Card>
          <Card className="workload-page__card">
            <CardHeader className="workload-page__card-header"><CardTitle className="workload-page__card-title text-sm">Capacity load</CardTitle></CardHeader>
            <CardContent className="workload-page__card-content text-sm"><p className="workload-page__capacity-status">Unavailable — no capacity source approved.</p><p className="workload-page__footnote text-xs text-muted-foreground">Overload risk is shown by counts and aging only while P3-D1 has no approved capacity source.</p></CardContent>
          </Card>
          <Card className="workload-page__card">
            <CardHeader className="workload-page__card-header"><CardTitle className="workload-page__card-title text-sm">All-type remaining workload ({extendedReport.workload.total})</CardTitle></CardHeader>
            <CardContent className="workload-page__card-content space-y-3 text-sm">
              <div className="workload-page__stat-list grid gap-2 sm:grid-cols-3">
                {extendedReport.workload.byType.map((item) => <button type="button" className="workload-page__stat rounded border p-2 text-left hover:bg-muted" key={item.key} onClick={() => setSelection({ memberName: item.key, columnLabel: "Remaining", tickets: item.tickets })}><span className="workload-page__stat-label font-medium">{item.key}</span><span className="workload-page__stat-value ml-2">{item.count}</span></button>)}
              </div>
              <p className="workload-page__section-label text-xs text-muted-foreground">By current assignee</p>
              <div className="workload-page__stat-list workload-page__stat-list--assignee grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {extendedReport.workload.byAssignee.map((item) => <button type="button" className="workload-page__stat rounded border p-2 text-left hover:bg-muted" key={item.key} onClick={() => setSelection({ memberName: item.key, columnLabel: "Remaining", tickets: item.tickets })}>{item.key}: {item.count}</button>)}
              </div>
              <div className="workload-page__flagged-links flex flex-wrap gap-3 text-xs text-muted-foreground">
                <button type="button" className="workload-page__flagged-link underline" onClick={() => setSelection({ memberName: "Other types", columnLabel: "Remaining", tickets: extendedReport.workload.otherTypes.tickets })}>Other types: {extendedReport.workload.otherTypes.count}</button>
                <button type="button" className="workload-page__flagged-link underline" onClick={() => setSelection({ memberName: "Unmapped statuses", columnLabel: "Flagged", tickets: extendedReport.workload.unmappedStatuses.tickets })}>Unmapped statuses: {extendedReport.workload.unmappedStatuses.count}</button>
              </div>
            </CardContent>
          </Card>
          <Card className="workload-page__card">
            <CardHeader className="workload-page__card-header"><CardTitle className="workload-page__card-title text-sm">WIP per member ({extendedReport.flow.currentWip})</CardTitle><p className="workload-page__card-description text-xs text-muted-foreground">As of {new Date(extendedReport.workload.asOf).toLocaleString()}</p></CardHeader>
            <CardContent className="workload-page__card-content space-y-2 text-sm">
              <div className="workload-page__table-wrapper overflow-auto"><table className="workload-page__table workload-page__table--aging w-full text-left"><thead><tr><th className="workload-page__table-head p-2">Member</th><th className="workload-page__table-head p-2 text-right">&lt; 7d</th><th className="workload-page__table-head p-2 text-right">7–14d</th><th className="workload-page__table-head p-2 text-right">≥ 14d</th><th className="workload-page__table-head p-2 text-right">Overdue</th></tr></thead><tbody>{extendedReport.workload.agingByMember.map((item) => <tr className="workload-page__table-row border-t" key={item.key}><td className="workload-page__table-cell p-2">{item.key}</td><td className="workload-page__table-cell p-2 text-right"><button type="button" className="workload-page__count-link underline" onClick={() => setSelection({ memberName: item.key, columnLabel: "Aging under 7 days", tickets: item.agingTickets })}>{item.underSeven}</button></td><td className="workload-page__table-cell p-2 text-right">{item.sevenToFourteen}</td><td className="workload-page__table-cell p-2 text-right">{item.fourteenOrMore}</td><td className="workload-page__table-cell p-2 text-right"><button type="button" className="workload-page__count-link underline" onClick={() => setSelection({ memberName: item.key, columnLabel: "Development overdue", tickets: item.overdueTickets })}>{item.overdueCount}</button></td></tr>)}</tbody></table></div>
              <p className="workload-page__footnote text-xs text-muted-foreground">Start not observed: {extendedReport.flow.startNotObserved} · User Story not covered: {extendedReport.flow.userStoriesNotCovered}</p>
            </CardContent>
          </Card>
          <Card className="workload-page__card">
            <CardHeader className="workload-page__card-header"><CardTitle className="workload-page__card-title text-sm">Priority load ({extendedReport.workload.priorityLoad.reduce((sum, row) => sum + row.count, 0)})</CardTitle><p className="workload-page__card-description text-xs text-muted-foreground">Unfinished all-type work by priority, type, and deadline bucket; as of {new Date(extendedReport.workload.asOf).toLocaleString()}</p></CardHeader>
            <CardContent className="workload-page__card-content"><div className="workload-page__table-wrapper overflow-auto"><table className="workload-page__table workload-page__table--priority w-full text-left text-sm"><thead><tr><th className="workload-page__table-head p-2">Priority</th><th className="workload-page__table-head p-2">Type</th><th className="workload-page__table-head p-2">Deadline</th><th className="workload-page__table-head p-2 text-right">Count</th></tr></thead><tbody>{extendedReport.workload.priorityLoad.map((row) => <tr className="workload-page__table-row border-t" key={`${row.priority}:${row.type}:${row.deadlineBucket}`}><td className="workload-page__table-cell p-2">{row.priority}</td><td className="workload-page__table-cell p-2">{row.type}</td><td className="workload-page__table-cell p-2">{row.deadlineBucket === "dueWithinSevenDays" ? "Due ≤ 7 days" : row.deadlineBucket === "noDeadline" ? "No deadline" : row.deadlineBucket}</td><td className="workload-page__table-cell p-2 text-right"><button type="button" className="workload-page__count-link underline" onClick={() => setSelection({ memberName: row.priority, columnLabel: `${row.type} · ${row.deadlineBucket}`, tickets: row.tickets })}>{row.count}</button></td></tr>)}</tbody></table></div></CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
