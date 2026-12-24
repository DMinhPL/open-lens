"use client";

import type { DailyReport } from "@/core/domain/types";
import { defineReportStream } from "@/core/streaming/report-stream";
import { useReportStream, type ReportStreamState } from "@/core/streaming/use-report-stream";

export interface DailyReportStreamQuery {
  projectId: number;
  date: string;
  assignee?: string | null;
}

export type DailyReportStreamState = ReportStreamState<DailyReport>;

/**
 * Daily Monitor report, streamed by `GET /api/openproject/daily-report-stream`. It is about
 * "today", so a cached copy only counts as fresh for a minute.
 */
export const dailyReportStream = defineReportStream<DailyReport, DailyReportStreamQuery>({
  path: "/api/openproject/daily-report-stream",
  params: ({ projectId, date, assignee }) => ({ projectId, date, assignee }),
  freshForSeconds: 60,
});

/** Pass `null` to skip; see `useReportStream` for caching and refresh behaviour. */
export function useDailyReportStream(query: DailyReportStreamQuery | null): DailyReportStreamState {
  return useReportStream(dailyReportStream, query);
}
