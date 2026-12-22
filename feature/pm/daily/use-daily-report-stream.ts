"use client";
import type { DailyReport } from "@/core/domain/types";
import { useSseStream } from "@/core/streaming/use-sse-stream";
export interface DailyReportStreamQuery { projectId: number; date: string; assignee?: string | null; }
export interface DailyReportStreamState { report: DailyReport | null; receivedCount: number; totalCount: number; isComplete: boolean; isLoading: boolean; error: string | null; }
/** PM Daily wrapper around the generic SSE stream. */
export function useDailyReportStream(query: DailyReportStreamQuery | null): DailyReportStreamState {
  const url = query ? `/api/openproject/daily-report-stream?projectId=${query.projectId}&date=${query.date}${query.assignee ? `&assignee=${encodeURIComponent(query.assignee)}` : ""}` : null;
  const { data, ...progress } = useSseStream<DailyReport>(url);
  return { report: data, ...progress };
}

