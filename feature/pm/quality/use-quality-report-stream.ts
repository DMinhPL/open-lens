"use client";

import type { DateRange, QualityReport } from "@/core/domain/types";
import { defineReportStream } from "@/core/streaming/report-stream";
import { useReportStream, type ReportStreamState } from "@/core/streaming/use-report-stream";

export interface QualityReportStreamQuery {
  projectId: number;
  range: DateRange;
}

export type QualityReportStreamState = ReportStreamState<QualityReport>;

/** Quality Analytics report, streamed by `GET /api/openproject/quality-report-stream`. */
export const qualityReportStream = defineReportStream<QualityReport, QualityReportStreamQuery>({
  path: "/api/openproject/quality-report-stream",
  params: ({ projectId, range }) => ({ projectId, from: range.from, to: range.to }),
  freshForSeconds: 300,
});

/** Pass `null` to skip; see `useReportStream` for caching and refresh behaviour. */
export function useQualityReportStream(query: QualityReportStreamQuery | null): QualityReportStreamState {
  return useReportStream(qualityReportStream, query);
}
