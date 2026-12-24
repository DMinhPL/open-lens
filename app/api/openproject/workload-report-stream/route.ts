import { getAllTimeRange } from "@/core/domain/date-range";
import { computeWorkloadExtensions, type ExtendedWorkloadReport } from "@/core/domain/workload-report";
import { computeFlowReport, type FlowReport } from "@/core/domain/flow-report";
import { computeOpenTaskBugWorkload } from "@/core/domain/workload";
import type { DateRange, FlowHistoryCoverage, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { getStatuses, getStatusHistoryForWorkPackages, getWorkPackagesForProjectChunked } from "@/core/openproject/openproject-client";
import { createSseResponse, createThrottle, jsonError } from "@/core/streaming/sse";
import type { StreamFrame } from "@/core/streaming/types";
import { isDevWorkType } from "@/core/domain/work-types";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const projectIdParam = new URL(request.url).searchParams.get("projectId");
  const projectId = Number(projectIdParam);
  if (!projectIdParam || !/^\d+$/.test(projectIdParam) || !Number.isSafeInteger(projectId) || projectId <= 0) return jsonError("projectId must be a positive integer");
  return createSseResponse<StreamFrame<{ workload: ExtendedWorkloadReport; flow: FlowReport; legacyWorkloadTotal: number }>>(request, async ({ send, signal }) => {
    const statuses = await getStatuses(); const range = getAllTimeRange(); const accumulated: WorkPackage[] = []; let history: StatusHistoryById = new Map(); let coverage: FlowHistoryCoverage | undefined; const shouldEmit = createThrottle(300);
    const build = () => { const flow = computeFlowReport(accumulated, range as DateRange, history, coverage); return { workload: computeWorkloadExtensions(accumulated, statuses, flow), flow, legacyWorkloadTotal: computeOpenTaskBugWorkload(accumulated, "assignee", [], statuses).reduce((sum, entry) => sum + entry.taskCount + entry.bugCount, 0) }; };
    let latestReport: ReturnType<typeof build> | undefined;
    await getWorkPackagesForProjectChunked(projectId, (items, receivedCount, totalCount) => { accumulated.push(...items); if (shouldEmit()) { latestReport = build(); send({ data: latestReport, receivedCount, totalCount, done: false }); } }, signal);
    const historyItems = accumulated.filter((wp) => isDevWorkType(wp.type));
    const historyController = new AbortController();
    const abortHistory = () => historyController.abort(signal.reason);
    signal.addEventListener("abort", abortHistory, { once: true });
    const historyTimeout = setTimeout(() => historyController.abort("history timeout"), 120_000);
    let rejectHistoryTimeout: ReturnType<typeof setTimeout> | undefined;
    let result: Awaited<ReturnType<typeof getStatusHistoryForWorkPackages>>;
    try {
      result = await Promise.race([
        getStatusHistoryForWorkPackages(historyItems, statuses, historyController.signal, ({ coverage: c }) => { coverage = { ...c, complete: Math.max(0, c.loaded - c.empty), unsupported: 0, partial: Math.max(0, c.total - c.loaded - c.failed - c.denied - c.aborted), terminal: c.failed + c.denied > 0 ? "partial" : c.loaded >= c.total ? "complete" : "partial" }; if (!signal.aborted && shouldEmit()) send({ data: latestReport ?? build(), receivedCount: accumulated.length, totalCount: accumulated.length, done: false }); }),
        new Promise<never>((_, reject) => { rejectHistoryTimeout = setTimeout(() => reject(new Error("Workload history timed out")), 120_000); }),
      ]);
    } finally {
      clearTimeout(historyTimeout);
      if (rejectHistoryTimeout) clearTimeout(rejectHistoryTimeout);
      signal.removeEventListener("abort", abortHistory);
    }
    const c = result.coverage; history = result.history; coverage = { ...c, complete: Math.max(0, c.loaded - c.empty), unsupported: 0, partial: Math.max(0, c.total - c.loaded - c.failed - c.denied - c.aborted), terminal: c.failed + c.denied > 0 ? "partial" : "complete" }; if (!signal.aborted) { latestReport = build(); send({ data: latestReport, receivedCount: accumulated.length, totalCount: accumulated.length, done: true }); }
  });
}
