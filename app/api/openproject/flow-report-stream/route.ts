import { parseDateRangeParams } from '@/core/domain/date-range';
import { computeFlowReport } from '@/core/domain/flow-report';
import type {
  DateRange,
  FlowHistoryCoverage,
  StatusHistoryById,
  WorkPackage,
} from '@/core/domain/types';
import {
  getProjectMembers,
  getStatuses,
  getStatusHistoryForWorkPackages,
  getWorkPackagesForProjectChunked,
} from '@/core/openproject/openproject-client';
import {
  createSseResponse,
  createThrottle,
  jsonError,
} from '@/core/streaming/sse';
import type { StreamFrame } from '@/core/streaming/types';
import { isDevWorkType } from '@/core/domain/work-types';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const url = new URL(request.url);
  const projectIdParam = url.searchParams.get('projectId');
  const projectId = Number(projectIdParam);
  const range = parseDateRangeParams(url.searchParams);
  if (
    !projectIdParam ||
    !/^\d+$/.test(projectIdParam) ||
    !Number.isSafeInteger(projectId) ||
    projectId <= 0
  )
    return jsonError('projectId must be a positive integer');
  if (!range)
    return jsonError('from and to must be yyyy-MM-dd dates with from <= to');
  return createSseResponse<StreamFrame<ReturnType<typeof computeFlowReport>>>(
    request,
    async ({ send, signal }) => {
      await getProjectMembers(projectId);
      const statuses = await getStatuses();
      const accumulated: WorkPackage[] = [];
      let history: StatusHistoryById = new Map();
      let coverage: FlowHistoryCoverage | undefined;
      const shouldEmit = createThrottle(300);
      const build = () =>
        computeFlowReport(accumulated, range as DateRange, history, coverage);
      let latestReport: ReturnType<typeof build> | undefined;
      await getWorkPackagesForProjectChunked(
        projectId,
        (items, receivedCount, totalCount) => {
          accumulated.push(...items);
          if (shouldEmit()) {
            latestReport = build();
            send({
              data: latestReport,
              receivedCount,
              totalCount,
              done: false,
            });
          }
        },
        signal,
      );
      latestReport ??= build();
      const result = await getStatusHistoryForWorkPackages(
        accumulated.filter((wp) => isDevWorkType(wp.type)),
        statuses,
        signal,
        (progress) => {
          const c = progress.coverage;
          coverage = {
            ...c,
            complete: Math.max(0, c.loaded - c.empty),
            unsupported: 0,
            partial: Math.max(
              0,
              c.total - c.loaded - c.failed - c.denied - c.aborted,
            ),
            terminal:
              c.failed + c.denied > 0
                ? 'partial'
                : c.loaded >= c.total
                  ? 'complete'
                  : 'partial',
          };
          if (!signal.aborted)
            send({
              ...progress,
              data: latestReport!,
              receivedCount: progress.receivedCount,
              totalCount: progress.totalCount,
              done: false,
            });
        },
      );
      history = result.history;
      const c = result.coverage;
      coverage = {
        ...c,
        complete: Math.max(0, c.loaded - c.empty),
        unsupported: 0,
        partial: Math.max(
          0,
          c.total - c.loaded - c.failed - c.denied - c.aborted,
        ),
        terminal:
          c.failed + c.denied > 0
            ? 'partial'
            : c.loaded >= c.total
              ? 'complete'
              : 'partial',
      };
      if (!signal.aborted) {
        latestReport = build();
        send({
          data: latestReport,
          receivedCount: accumulated.length,
          totalCount: accumulated.length,
          done: true,
        });
      }
    },
  );
}
