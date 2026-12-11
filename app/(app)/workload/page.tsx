"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useFilters } from "@/core/filters-context";
import { useGetProjectWorkloadQuery } from "@/core/api/api-slice";
import { useAppSelector } from "@/core/store/hooks";
import { computeOpenTaskBugWorkload } from "@/core/domain/workload";
import { WorkloadChart } from "@/components/dashboard/workload-chart";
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

const GROUP_OPTIONS: { value: WorkloadGroupBy; label: string }[] = [
  { value: "assignee", label: "Assignee" },
  { value: "priority", label: "Priority" },
  { value: "project", label: "Project" },
];

export default function WorkloadPage() {
  const { project, projects } = useFilters();
  const statuses = useAppSelector((state) => state.common.statuses);
  const [groupBy, setGroupBy] = useState<WorkloadGroupBy>("assignee");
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

  if (!hasValidProject) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Team workload</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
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
        <CardHeader className="workload-page__header flex flex-row items-center justify-between space-y-0">
          <CardTitle className="workload-page__title text-sm font-medium">
            Open Task and Bug workload for {projectName} by{" "}
            {GROUP_OPTIONS.find((g) => g.value === groupBy)?.label.toLowerCase()}
          </CardTitle>
          <Tabs value={groupBy} onValueChange={(v) => setGroupBy(v as WorkloadGroupBy)}>
            <TabsList>
              {GROUP_OPTIONS.map((g) => (
                <TabsTrigger key={g.value} value={g.value}>
                  {g.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="workload-page__content">
          {loading ? (
            <Skeleton className="workload-page__loading h-64 w-full" />
          ) : (
            <WorkloadChart
              data={workload}
              onSegmentClick={(entry, segment) => setSelection(workloadSegmentSelection(entry, segment))}
            />
          )}
          <p className="workload-page__note mt-3 text-xs text-muted-foreground">
            Tasks and Bugs not yet finished by development (Open, Pending or In Progress). QC (Resolved, In
            Reviewed) and finished work are excluded. Current snapshot: the date range does not change this chart.
            Select a Task or Bug segment to list its tickets.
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
