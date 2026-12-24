import { computeDailyReport } from "@/core/domain/daily-report";
import { localDateStart, formatLocalDate } from "@/core/domain/local-time";
import type { DailyReport, WorkPackage } from "@/core/domain/types";
import { getProjectMembers, getStatuses, getStatusHistoryForWorkPackages, getWorkPackagesForProjectChunked } from "@/core/openproject/openproject-client";
import { createSseResponse, createThrottle, jsonError } from "@/core/streaming/sse";
import type { StreamFrame } from "@/core/streaming/types";
import { isDevWorkType } from "@/core/domain/work-types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const projectIdParam = url.searchParams.get("projectId");
  const projectId = Number(projectIdParam);
  const selectedDate = url.searchParams.get("date") ?? formatLocalDate(new Date());
  const assignee = url.searchParams.get("assignee");
  if (!projectIdParam || !/^\d+$/.test(projectIdParam) || !Number.isSafeInteger(projectId) || projectId <= 0) return jsonError("projectId must be a positive integer");
  if (!localDateStart(selectedDate)) return jsonError("date must be yyyy-MM-dd");
  return createSseResponse<StreamFrame<DailyReport> & Partial<import("@/core/domain/types").HistoryProgress>>(request, async ({ send, signal }) => {
    const [members, statuses] = await Promise.all([getProjectMembers(projectId), getStatuses()]);
    const accumulated: WorkPackage[] = [];
    const throttle = createThrottle(250);
    let history: import("@/core/domain/types").StatusHistoryById = new Map();
    let normalized = new Map<number, readonly import("@/core/domain/normalized-event").NormalizedEvent[]>();
    let historyCoverage: import("@/core/domain/types").FlowHistoryCoverage | undefined;
    const build = () => ({ ...computeDailyReport(accumulated, members, statuses, selectedDate, assignee, new Date(), normalized, history), historyCoverage });
    let latestReport: ReturnType<typeof build> | undefined;
    await getWorkPackagesForProjectChunked(projectId, (chunk, receivedCount, totalCount) => {
      accumulated.push(...chunk);
      if (throttle() && !signal.aborted) { latestReport = build(); send({ data: latestReport, receivedCount, totalCount, done: false }); }
    }, signal);
    latestReport ??= build();
    const historyWorkPackages = accumulated.filter((wp) => isDevWorkType(wp.type));
    const result = await getStatusHistoryForWorkPackages(historyWorkPackages, statuses, signal, ({ coverage }) => {
      historyCoverage = { ...coverage, complete: coverage.loaded - coverage.empty, unsupported: 0, partial: coverage.total - coverage.loaded - coverage.failed - coverage.denied - coverage.aborted, terminal: coverage.failed + coverage.denied > 0 ? (coverage.loaded === 0 ? "error" : "partial") : coverage.loaded >= coverage.total ? "complete" : "partial" };
      if (!signal.aborted) send({ phase: "history", coverage, data: latestReport!, receivedCount: coverage.loaded, totalCount: coverage.total, done: false });
    });
    history = new Map(result.history);
    normalized = new Map(result.normalized);
    if (!signal.aborted) { latestReport = build(); send({ data: latestReport, receivedCount: accumulated.length, totalCount: accumulated.length, done: true }); }
  });
}
