"use client";

import type { StoryMapReport } from "@/core/domain/story-map";
import type { DateRange } from "@/core/domain/types";
import { defineReportStream } from "@/core/streaming/report-stream";
import { useReportStream, type ReportStreamState } from "@/core/streaming/use-report-stream";

export interface StoryMapReportStreamQuery {
  projectId: number;
  range: DateRange;
}

export type StoryMapReportStreamState = ReportStreamState<StoryMapReport>;

/** Story Map report, streamed by `GET /api/openproject/story-map-report-stream`. */
export const storyMapReportStream = defineReportStream<StoryMapReport, StoryMapReportStreamQuery>({
  path: "/api/openproject/story-map-report-stream",
  params: ({ projectId, range }) => ({ projectId, from: range.from, to: range.to }),
  freshForSeconds: 300,
});

/** Pass `null` to skip; see `useReportStream` for caching and refresh behaviour. */
export function useStoryMapReportStream(query: StoryMapReportStreamQuery | null): StoryMapReportStreamState {
  return useReportStream(storyMapReportStream, query);
}
