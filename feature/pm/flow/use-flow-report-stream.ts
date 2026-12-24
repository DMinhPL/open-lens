"use client";

import type { FlowReport } from "@/core/domain/flow-report";
import type { DateRange } from "@/core/domain/types";
import { defineReportStream } from "@/core/streaming/report-stream";
import { useReportStream, type ReportStreamState } from "@/core/streaming/use-report-stream";

export interface FlowReportStreamQuery {
  projectId: number;
  range: DateRange;
}

export type FlowReportStreamState = ReportStreamState<FlowReport>;

/** Flow Analytics report, streamed by `GET /api/openproject/flow-report-stream`. */
export const flowReportStream = defineReportStream<FlowReport, FlowReportStreamQuery>({
  path: "/api/openproject/flow-report-stream",
  params: ({ projectId, range }) => ({ projectId, from: range.from, to: range.to }),
  freshForSeconds: 300,
});

/** Pass `null` to skip; see `useReportStream` for caching and refresh behaviour. */
export function useFlowReportStream(query: FlowReportStreamQuery | null): FlowReportStreamState {
  return useReportStream(flowReportStream, query);
}
