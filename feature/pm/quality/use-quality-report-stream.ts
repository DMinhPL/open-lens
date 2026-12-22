"use client";
import type { DateRange, QualityReport } from "@/core/domain/types";
import { useSseStream } from "@/core/streaming/use-sse-stream";
export interface QualityReportStreamQuery { projectId: number; range: DateRange; }
export interface QualityReportStreamState { report: QualityReport | null; receivedCount: number; totalCount: number; isComplete: boolean; isLoading: boolean; error: string | null; }
/** PM Quality wrapper around the generic SSE stream. */
export function useQualityReportStream(query: QualityReportStreamQuery | null): QualityReportStreamState {
  const url = query ? `/api/openproject/quality-report-stream?projectId=${query.projectId}&from=${query.range.from}&to=${query.range.to}` : null;
  const { data, ...progress } = useSseStream<QualityReport>(url);
  return { report: data, ...progress };
}

