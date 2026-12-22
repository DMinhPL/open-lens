"use client";
import { useSseStream } from "@/core/streaming/use-sse-stream";
import type { DateRange, MemberReport } from "@/core/domain/types";
export function useMemberReportStream(query: { projectId: number; member: string; range: DateRange } | null) {
  const url = query ? `/api/openproject/member-report-stream?projectId=${query.projectId}&member=${encodeURIComponent(query.member)}&from=${query.range.from}&to=${query.range.to}` : null;
  const { data, ...progress } = useSseStream<MemberReport>(url);
  return { report: data, ...progress };
}
