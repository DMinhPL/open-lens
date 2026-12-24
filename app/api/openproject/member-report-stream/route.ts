import { computeMemberReport } from "@/core/domain/member-report";
import { parseDateRangeParams } from "@/core/domain/date-range";
import type { DateRange, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { getProjectMembers, getStatuses, getStatusHistoryForWorkPackages, getWorkPackagesForProjectChunked } from "@/core/openproject/openproject-client";
import { createSseResponse, createThrottle, jsonError } from "@/core/streaming/sse";
import type { StreamFrame } from "@/core/streaming/types";
import { isDevWorkType } from "@/core/domain/work-types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url); const projectIdParam = url.searchParams.get("projectId"); const projectId = Number(projectIdParam); const member = url.searchParams.get("member"); const range = parseDateRangeParams(url.searchParams);
  if (!projectIdParam || !/^\d+$/.test(projectIdParam) || !Number.isSafeInteger(projectId) || projectId <= 0) return jsonError("projectId must be a positive integer");
  if (!member) return jsonError("member is required");
  if (!range) return jsonError("from and to must be yyyy-MM-dd dates with from <= to");
  const members = await getProjectMembers(projectId);
  if (member !== "Unassigned" && !members.some((candidate) => candidate.name === member)) return new Response(JSON.stringify({ error: "Member not found" }), { status: 404, headers: { "content-type": "application/json" } });
  return createSseResponse<StreamFrame<ReturnType<typeof computeMemberReport>>>(request, async ({ send, signal }) => {
    const statuses = await getStatuses(); const accumulated: WorkPackage[] = []; let history: StatusHistoryById = new Map(); let normalized = new Map(); const shouldEmit = createThrottle(300);
    const build = () => computeMemberReport(accumulated, member, range as DateRange, history, normalized);
    let latestReport: ReturnType<typeof build> | undefined;
    await getWorkPackagesForProjectChunked(projectId, (items, receivedCount, totalCount) => { accumulated.push(...items); if (shouldEmit()) { latestReport = build(); send({ data: latestReport, receivedCount, totalCount, done: false }); } }, signal);
    latestReport ??= build();
    const result = await getStatusHistoryForWorkPackages(accumulated.filter((wp) => isDevWorkType(wp.type)), statuses, signal, (progress) => { if (!signal.aborted) send({ ...progress, data: latestReport!, receivedCount: progress.receivedCount, totalCount: progress.totalCount, done: false }); });
    history = result.history; normalized = result.normalized as typeof normalized; if (!signal.aborted) { latestReport = build(); send({ data: latestReport, receivedCount: accumulated.length, totalCount: accumulated.length, done: true }); }
  });
}
