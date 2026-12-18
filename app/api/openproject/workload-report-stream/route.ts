import { getAllTimeRange } from "@/core/domain/date-range";
import { computeWorkloadExtensions, type ExtendedWorkloadReport } from "@/core/domain/workload-report";
import { computeFlowReport, type FlowReport } from "@/core/domain/flow-report";
import { computeOpenTaskBugWorkload } from "@/core/domain/workload";
import type { DateRange, FlowHistoryCoverage, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { getStatuses, getStatusHistoryForWorkPackages, getWorkPackagesForProjectChunked } from "@/core/openproject/openproject-client";
import { createSseResponse, createThrottle, jsonError } from "@/core/streaming/sse";
import type { StreamFrame } from "@/core/streaming/types";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const projectIdParam = new URL(request.url).searchParams.get("projectId");
  const projectId = Number(projectIdParam);
  if (!projectIdParam || !/^\d+$/.test(projectIdParam) || !Number.isSafeInteger(projectId) || projectId <= 0) return jsonError("projectId must be a positive integer");
  return createSseResponse<StreamFrame<{ workload: ExtendedWorkloadReport; flow: FlowReport; legacyWorkloadTotal: number }>>(request, async ({ send, signal }) => {
    const statuses = await getStatuses(); const range = getAllTimeRange(); const accumulated: WorkPackage[] = []; let history: StatusHistoryById = new Map(); let coverage: FlowHistoryCoverage | undefined; const shouldEmit = createThrottle(300);
    const build = () => { const flow = computeFlowReport(accumulated, range as DateRange, history, coverage); return { workload: computeWorkloadExtensions(accumulated, statuses, flow), flow, legacyWorkloadTotal: computeOpenTaskBugWorkload(accumulated, "assignee", [], statuses).reduce((sum, entry) => sum + entry.taskCount + entry.bugCount, 0) }; };
    await getWorkPackagesForProjectChunked(projectId, (items, receivedCount, totalCount) => { accumulated.push(...items); if (shouldEmit()) send({ data: build(), receivedCount, totalCount, done: false }); }, signal);
    const historyItems = accumulated.filter((wp) => wp.type === "Task" || wp.type === "Bug");
    const result = await getStatusHistoryForWorkPackages(historyItems, statuses, signal, ({ coverage: c }) => { coverage = { ...c, complete: Math.max(0, c.loaded - c.empty), unsupported: 0, partial: Math.max(0, c.total - c.loaded - c.failed - c.denied - c.aborted), terminal: c.failed + c.denied > 0 ? "partial" : c.loaded >= c.total ? "complete" : "partial" }; if (!signal.aborted) send({ data: build(), receivedCount: accumulated.length, totalCount: accumulated.length, done: false }); });
    const c = result.coverage; history = result.history; coverage = { ...c, complete: Math.max(0, c.loaded - c.empty), unsupported: 0, partial: Math.max(0, c.total - c.loaded - c.failed - c.denied - c.aborted), terminal: c.failed + c.denied > 0 ? "partial" : c.loaded >= c.total ? "complete" : "partial" }; if (!signal.aborted) send({ data: build(), receivedCount: accumulated.length, totalCount: accumulated.length, done: true });
  });
}
