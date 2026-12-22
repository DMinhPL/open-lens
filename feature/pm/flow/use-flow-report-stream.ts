"use client";
import type { DateRange } from "@/core/domain/types";
import type { FlowReport } from "@/core/domain/flow-report";
import { useSseStream } from "@/core/streaming/use-sse-stream";
export interface FlowReportStreamQuery { projectId: number; range: DateRange; }
export interface FlowReportStreamState { report: FlowReport | null; receivedCount: number; totalCount: number; isComplete: boolean; isLoading: boolean; error: string | null; }
/** PM Flow wrapper around the generic SSE stream. */
export function useFlowReportStream(query: FlowReportStreamQuery | null): FlowReportStreamState {
  const url = query ? `/api/openproject/flow-report-stream?projectId=${query.projectId}&from=${query.range.from}&to=${query.range.to}` : null;
  const { data, ...progress } = useSseStream<FlowReport>(url);
  return { report: data, ...progress };
}

