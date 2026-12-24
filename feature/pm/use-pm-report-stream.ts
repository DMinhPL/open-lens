"use client";

import type { DateRange, ProjectManagerReport } from "@/core/domain/types";
import { defineReportStream } from "@/core/streaming/report-stream";
import { useReportStream, type ReportStreamState } from "@/core/streaming/use-report-stream";

export interface PmReportStreamQuery {
  projectId: number;
  range: DateRange;
}

export type PmReportStreamState = ReportStreamState<ProjectManagerReport>;

/** Team Overview report, streamed by `GET /api/openproject/pm-report-stream`. */
export const pmReportStream = defineReportStream<ProjectManagerReport, PmReportStreamQuery>({
  path: "/api/openproject/pm-report-stream",
  params: ({ projectId, range }) => ({ projectId, from: range.from, to: range.to }),
  freshForSeconds: 300,
});

/** Pass `null` to skip; see `useReportStream` for caching and refresh behaviour. */
export function usePmReportStream(query: PmReportStreamQuery | null): PmReportStreamState {
  return useReportStream(pmReportStream, query);
}
