"use client";
import type { DailyReport } from "@/core/domain/types";
import { useSseStream } from "@/core/streaming/use-sse-stream";

export function useDailyReportStream(query: { projectId: number; date: string; assignee?: string | null } | null) {
  const url = query ? `/api/openproject/daily-report-stream?projectId=${query.projectId}&date=${query.date}${query.assignee ? `&assignee=${encodeURIComponent(query.assignee)}` : ""}` : null;
  const { data, ...progress } = useSseStream<DailyReport>(url);
  return { report: data, ...progress };
}
