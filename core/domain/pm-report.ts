import { getStatusNames } from "@/core/colors/status-colors";
import { computeMemberWorkload, computeProjectOverview } from "@/core/domain/pm-stats";
import {
  computeBurnup,
  computeCumulativeFlow,
  computeLeadTime,
  computeLifecycleCycleTime,
  countEstimatedCompletions,
  computeStatusBreakdown,
  computeTrend,
  computeTypeBreakdown,
  computeWeeklyThroughput,
} from "@/core/domain/stats";
import type {
  DateRange,
  OpenProjectProjectMember,
  OpenProjectStatus,
  ProjectManagerReport,
  HistoryCoverage,
  StatusHistoryById,
  WorkPackage,
} from "@/core/domain/types";
import { computeOpenTaskBugWorkload } from "@/core/domain/workload";
import { computeDeliveryReport } from "@/core/domain/delivery-report";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import { isDevWorkType } from "@/core/domain/work-types";

/** Builds the compact read model consumed by Project Manager mode. */
export function computeProjectManagerReport(
  workPackages: WorkPackage[],
  members: OpenProjectProjectMember[],
  statuses: OpenProjectStatus[],
  range: DateRange,
  history: StatusHistoryById = new Map(),
  historyCoverage?: HistoryCoverage,
  normalized: ReadonlyMap<number, readonly NormalizedEvent[]> = new Map(),
): ProjectManagerReport {
  const flowWorkPackages = workPackages.filter((wp) => isDevWorkType(wp.type));
  const loaded = flowWorkPackages.filter((wp) => history.has(wp.id)).length;
  const total = flowWorkPackages.length;
  // Every coverage counter is about Task/Bug, the population the flow charts use (C6): the loader's
  // Task/Bug counts are used when it provides them, the all-type counts otherwise.
  const counts = historyCoverage?.taskBug ?? historyCoverage;
  const empty = counts?.empty ?? 0;
  const denied = counts?.denied ?? 0;
  const failed = counts?.failed ?? 0;
  const aborted = counts?.aborted ?? 0;
  // Denied/failed/aborted requests are not inserted into history, so they must be
  // removed from the not-attempted remainder before exposing the partial count.
  const notAttempted = Math.max(0, total - loaded - denied - failed - aborted);
  const unsupported = historyCoverage
    ? (loaded === 0 && denied === 0 && failed === 0 && aborted === 0 ? total : 0)
    : (history.size === 0 && total > 0 ? total : 0);
  const partial = notAttempted > 0 || denied > 0 || failed > 0 || aborted > 0;
  const terminal = failed > 0 ? "error" : unsupported > 0 ? "unsupported" : partial ? "partial" : "complete";
  const lifecycleCycleTime = computeLifecycleCycleTime(workPackages, range, history);
  const leadTime = computeLeadTime(workPackages, range, history);
  return {
    overview: computeProjectOverview(workPackages, members, statuses),
    memberStats: computeMemberWorkload(workPackages, members, statuses).filter(
      (member) => member.totalCount > 0,
    ),
    // Same rule as the Workload page: only Task/Bug whose development is not finished.
    workload: computeOpenTaskBugWorkload(
      workPackages,
      "assignee",
      members.map((member) => member.name),
      statuses,
    ),
    statusBreakdown: computeStatusBreakdown(workPackages, getStatusNames(statuses)),
    typeBreakdown: computeTypeBreakdown(workPackages),
    trend: computeTrend(workPackages, range, history),
    burnup: computeBurnup(workPackages, range, history),
    cfd: computeCumulativeFlow(workPackages, range, history),
    throughput: computeWeeklyThroughput(workPackages, range, history),
    leadTime: leadTime.points,
    leadTimeExclusions: leadTime.exclusions,
    cycleTime: lifecycleCycleTime.points,
    cycleTimeExcludedCount: lifecycleCycleTime.excludedCount,
    cycleTimeExclusions: lifecycleCycleTime.exclusions,
    // Task/Bug completed in the range only, the population of the charts that show this label (C5).
    completionFallbackCount: countEstimatedCompletions(workPackages, range, history),
    flowHistory: {
      loaded,
      total,
      complete: Math.max(0, loaded - empty),
      empty,
      denied,
      failed,
      unsupported,
      partial: notAttempted,
      aborted,
      terminal,
    },
    delivery: computeDeliveryReport(workPackages, range, normalized, statuses),
    generatedAt: new Date().toISOString(),
  };
}

