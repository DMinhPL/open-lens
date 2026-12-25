import { isCompletedStatus } from "@/core/domain/completion";
import { parseDateRangeParams } from "@/core/domain/date-range";
import { computeStoryMap, type StoryMapReport } from "@/core/domain/story-map";
import type { DateRange, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { isEpicType, isUserStoryType, toDevWorkType } from "@/core/domain/work-types";
import { getStatuses, getStatusHistoryForWorkPackages, getWorkPackagesForProjectChunked } from "@/core/openproject/openproject-client";
import { createSseResponse, createThrottle, jsonError } from "@/core/streaming/sse";
import type { StreamFrame } from "@/core/streaming/types";

export const dynamic = "force-dynamic";

/**
 * Only finished children of a story or an Epic need status history: it dates their verified
 * completion, which decides whether a Complete story finished inside the range (spec D15).
 */
function needsHistory(wp: WorkPackage, byId: ReadonlyMap<number, WorkPackage>): boolean {
  if (!toDevWorkType(wp.type) || wp.parentId === undefined || !isCompletedStatus(wp.statusLabel ?? wp.status)) return false;
  const parent = byId.get(wp.parentId);
  return !!parent && (isUserStoryType(parent.type) || isEpicType(parent.type));
}

/** Story Map report (spec @doc/specs/2026-12-25/story-map-parking-lot-diagram), streamed like the Flow and Quality reports. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const projectIdParam = url.searchParams.get("projectId");
  const projectId = Number(projectIdParam);
  const range = parseDateRangeParams(url.searchParams);
  if (!projectIdParam || !/^\d+$/.test(projectIdParam) || !Number.isSafeInteger(projectId) || projectId <= 0) return jsonError("projectId must be a positive integer");
  if (!range) return jsonError("from and to must be yyyy-MM-dd dates with from <= to");
  return createSseResponse<StreamFrame<StoryMapReport>>(request, async ({ send, signal }) => {
    const statuses = await getStatuses();
    const accumulated: WorkPackage[] = [];
    let history: StatusHistoryById = new Map();
    const shouldEmit = createThrottle(300);
    const build = () => computeStoryMap({ workPackages: accumulated, range: range as DateRange, history, statuses, asOf: new Date() });
    let latestReport: StoryMapReport | undefined;
    await getWorkPackagesForProjectChunked(projectId, (items, receivedCount, totalCount) => {
      accumulated.push(...items);
      if (shouldEmit()) { latestReport = build(); send({ data: latestReport, receivedCount, totalCount, done: false }); }
    }, signal);
    latestReport ??= build();
    const byId = new Map(accumulated.map((wp) => [wp.id, wp]));
    const result = await getStatusHistoryForWorkPackages(accumulated.filter((wp) => needsHistory(wp, byId)), statuses, signal, (progress) => {
      if (!signal.aborted) send({ ...progress, data: latestReport!, receivedCount: progress.receivedCount, totalCount: progress.totalCount, done: false });
    });
    history = result.history;
    if (!signal.aborted) { latestReport = build(); send({ data: latestReport, receivedCount: accumulated.length, totalCount: accumulated.length, done: true }); }
  });
}
