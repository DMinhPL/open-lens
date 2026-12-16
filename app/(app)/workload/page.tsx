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
import {
  MemberTicketsDialog,
  WORKLOAD_DIALOG_DESCRIPTION,
  workloadSegmentSelection,
  type MemberTicketsSelection,
} from "@/feature/pm/components/member-tickets-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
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
    isFetching: loading,
    error: queryError,
  } = useGetProjectWorkloadQuery(hasValidProject ? projectId : skipToken);
  const error = queryError ? (queryError as { message?: string }).message ?? "Request failed" : null;
  const workPackages = useMemo(() => data?.workPackages ?? [], [data]);
  const members = useMemo(() => data?.members ?? [], [data]);
  const projectName = projects.find((candidate) => candidate.id === projectId)?.name ?? "Selected project";

  // Only Task/Bug whose development is not finished (Open, Pending, In Progress); same rule as the PM page.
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

  if (error) {
    return <p className="workload-page__error text-sm text-destructive">Failed to load data: {error}</p>;
  }

  return (
    <div className="workload-page flex flex-col gap-4">
      <Card className="workload-page__card">
        <CardHeader className="workload-page__header flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <CardTitle className="workload-page__title text-sm font-medium">
            Open Task and Bug workload for {projectName} by{" "}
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
          {loading ? (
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
                  columnLabel: "Open tasks and bugs",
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
          <p className="workload-page__note mt-3 text-xs text-muted-foreground">
            Tasks and Bugs not yet finished by development (Open, Pending or In Progress). QC (Resolved, In
            Reviewed) and finished work are excluded. Current snapshot: the date range does not change this chart.
            {view === "network"
              ? "Select a person to list their tickets."
              : "Select a Task or Bug segment to list its tickets."}
          </p>
          <MemberTicketsDialog
            selection={selection}
            onClose={() => setSelection(null)}
            description={WORKLOAD_DIALOG_DESCRIPTION}
          />
        </CardContent>
      </Card>
    </div>
  );
}
