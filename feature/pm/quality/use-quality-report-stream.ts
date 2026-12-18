"use client";
import type { DateRange, QualityReport } from "@/core/domain/types";
import { useSseStream } from "@/core/streaming/use-sse-stream";
export function useQualityReportStream(query: { projectId: number; range: DateRange } | null) {
  const url = query ? `/api/openproject/quality-report-stream?projectId=${query.projectId}&from=${query.range.from}&to=${query.range.to}` : null;
  const { data, ...progress } = useSseStream<QualityReport>(url);
  return { report: data, ...progress };
}
