"use client";

import type { DateRange, MemberReport } from "@/core/domain/types";
import { defineReportStream } from "@/core/streaming/report-stream";
import { useReportStream, type ReportStreamState } from "@/core/streaming/use-report-stream";

export interface MemberReportStreamQuery {
  projectId: number;
  member: string;
  range: DateRange;
}

export type MemberReportStreamState = ReportStreamState<MemberReport>;

/** Member detail report, streamed by `GET /api/openproject/member-report-stream`. */
export const memberReportStream = defineReportStream<MemberReport, MemberReportStreamQuery>({
  path: "/api/openproject/member-report-stream",
  params: ({ projectId, member, range }) => ({ projectId, member, from: range.from, to: range.to }),
  freshForSeconds: 300,
});

/** Pass `null` to skip; see `useReportStream` for caching and refresh behaviour. */
export function useMemberReportStream(query: MemberReportStreamQuery | null): MemberReportStreamState {
  return useReportStream(memberReportStream, query);
}
