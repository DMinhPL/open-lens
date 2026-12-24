"use client";

import type { FlowReport } from "@/core/domain/flow-report";
import type { ExtendedWorkloadReport } from "@/core/domain/workload-report";
import { defineReportStream } from "@/core/streaming/report-stream";
import { useReportStream, type ReportStreamState } from "@/core/streaming/use-report-stream";

export interface WorkloadReportPayload {
  workload: ExtendedWorkloadReport;
  flow: FlowReport;
}

export interface WorkloadReportStreamQuery {
  projectId: number;
}

export type WorkloadReportStreamState = ReportStreamState<WorkloadReportPayload>;

/** Workload + flow report for one project, streamed by `GET /api/openproject/workload-report-stream`. */
export const workloadReportStream = defineReportStream<WorkloadReportPayload, WorkloadReportStreamQuery>({
  path: "/api/openproject/workload-report-stream",
  params: ({ projectId }) => ({ projectId }),
  freshForSeconds: 300,
});

/** Pass `null` to skip; see `useReportStream` for caching and refresh behaviour. */
export function useWorkloadReportStream(query: WorkloadReportStreamQuery | null): WorkloadReportStreamState {
  return useReportStream(workloadReportStream, query);
}
