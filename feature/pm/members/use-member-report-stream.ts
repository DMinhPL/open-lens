"use client";
import { useSseStream } from "@/core/streaming/use-sse-stream";
import type { DateRange, MemberReport } from "@/core/domain/types";
export interface MemberReportStreamQuery { projectId: number; member: string; range: DateRange; }
export interface MemberReportStreamState { report: MemberReport | null; receivedCount: number; totalCount: number; isComplete: boolean; isLoading: boolean; error: string | null; }
/** PM Member wrapper around the generic SSE stream. */
export function useMemberReportStream(query: MemberReportStreamQuery | null): MemberReportStreamState {
  const url = query ? `/api/openproject/member-report-stream?projectId=${query.projectId}&member=${encodeURIComponent(query.member)}&from=${query.range.from}&to=${query.range.to}` : null;
  const { data, ...progress } = useSseStream<MemberReport>(url);
  return { report: data, ...progress };
}

