import { readFileSync } from "node:fs";
import { computeDailyReport } from "@/core/domain/daily-report";
import { computeProjectManagerReport } from "@/core/domain/pm-report";
import { computeFlowReport } from "@/core/domain/flow-report";
import { computeQualityReport } from "@/core/domain/quality-report";
import { flowStageOn } from "@/core/domain/flow";
import { formatLocalDate } from "@/core/domain/local-time";
import { fetchConcurrently } from "@/core/streaming/fetch-concurrently";
import { fetchActivitiesForWorkPackage, fetchStatuses, fetchWorkPackagesForProject, normalizeActivities, parseStatusTransitions } from "@/core/openproject/openproject-api";
import type { HistoryCoverage } from "@/core/domain/types";

function readEnv(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=]+)\s*=\s*(.*?)\s*$/);
    if (match) values[match[1].trim()] = match[2].trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}

const env = readEnv("C:/DM/Mine/Sources/op-readonly.env");
const instanceUrl = env.OP_URL;
const token = env.OP_TOKEN;
if (!instanceUrl || !token) throw new Error("missing live settings");

async function main() {
const allWorkPackages = await fetchWorkPackagesForProject(instanceUrl, token, 2145);
const statuses = await fetchStatuses(instanceUrl, token);
const flowWorkPackages = allWorkPackages.filter((wp) => wp.type === "Task" || wp.type === "Bug");
const coverage: HistoryCoverage = { total: flowWorkPackages.length, loaded: 0, cached: 0, empty: 0, denied: 0, failed: 0, aborted: 0 };
const history = new Map<number, readonly { at: string; status: string }[]>();
const normalized = new Map<number, ReturnType<typeof normalizeActivities>["events"]>();
const outcomeReason = new Map<number, string>();
const activityStats = new Map<number, { transitions: number; statusLines: number; transitionStatus: string | null }>();
let normalizedStatusCount = 0;
let parsedStatusCount = 0;
const recoveredWorkPackages = new Set<number>();
let deadlineParseFailures = 0;
const activityCache = new Map<number, Awaited<ReturnType<typeof fetchActivitiesForWorkPackage>>>();
let coldRequestCount = 0;
const coldStartedAt = performance.now();
const outcomes = await fetchConcurrently(
  flowWorkPackages,
  async (wp, signal) => {
    coldRequestCount++;
    const result = await fetchActivitiesForWorkPackage(instanceUrl, token, wp.id, signal);
    if (result.status === "ok") activityCache.set(wp.id, result);
    return result;
  },
  { concurrency: 4, retries: 2, timeoutMs: 10_000 },
);
for (const outcome of outcomes) {
  if (outcome.status === "aborted") { coverage.aborted++; outcomeReason.set(outcome.item.id, "aborted"); }
  else if (outcome.status === "failed") { coverage.failed++; outcomeReason.set(outcome.item.id, "failed"); }
  else {
    const result = outcome.value as Awaited<ReturnType<typeof fetchActivitiesForWorkPackage>>;
    if (result.status === "denied") { coverage.denied++; outcomeReason.set(outcome.item.id, "denied"); }
    else if (result.status !== "ok") { coverage.failed++; outcomeReason.set(outcome.item.id, "failed"); }
    else {
      const knownStatuses = statuses.map((status) => status.name);
      const transitions = parseStatusTransitions(result.activities, knownStatuses) ?? [];
      parsedStatusCount += transitions.length;
      const statusLines = result.activities.reduce((count, activity) => count + (activity.details ?? []).filter((detail) => /^Status (?:set to|changed from)\b/i.test(detail.raw ?? "")).length, 0);
      for (const activity of result.activities) if ((activity.details ?? []).some((detail, index) => index > 0 && /^Status (?:set to|changed from)\b/i.test(detail.raw ?? ""))) recoveredWorkPackages.add(outcome.item.id);
      activityStats.set(outcome.item.id, { transitions: transitions.length, statusLines, transitionStatus: transitions.at(-1)?.status ?? null });
      history.set(outcome.item.id, transitions);
      coverage.loaded++;
      if (!transitions.length) coverage.empty++;
      outcomeReason.set(outcome.item.id, transitions.length ? "other" : "empty");
      // Execute the same normalization path as the app; do not retain its payload.
      const normalization = normalizeActivities(result.activities, knownStatuses, outcome.item.id, "status-history-v1");
      normalizedStatusCount += normalization.events.filter((event) => event.kind === "status").length;
      normalized.set(outcome.item.id, normalization.events);
      deadlineParseFailures += result.activities.filter((activity) => {
        const text = activity.details?.map((detail) => detail.raw ?? "").join(" ") ?? "";
        return /^(Release Dev|Finish date)\b/i.test(text) && !normalization.events.some((event) => event.activityId === activity.id && event.kind === "deadline");
      }).length;
    }
  }
}
const today = formatLocalDate(new Date());
const pmFrom = formatLocalDate(new Date(new Date(`${today}T00:00:00+07:00`).getTime() - 89 * 86400000));
const pmReport = computeProjectManagerReport(allWorkPackages, [], statuses, { from: pmFrom, to: today }, history, coverage);
const flowReport = computeFlowReport(allWorkPackages, { from: pmFrom, to: today }, history, undefined, { asOf: new Date().toISOString() });
const qualityReport = computeQualityReport(allWorkPackages, { from: pmFrom, to: today }, history, undefined, normalized);
const qualityBugInflow = qualityReport.bugInflow.map((bucket) => ({ date: bucket.date.slice(0, 10), count: bucket.count, ticketIds: bucket.tickets.map((ticket) => ticket.id) }));
const flowBugInflow = flowReport.weekly.map((bucket) => ({ date: bucket.date.slice(0, 10), count: bucket.tickets.inflow.filter((ticket) => ticket.type === "Bug").length, ticketIds: bucket.tickets.inflow.filter((ticket) => ticket.type === "Bug").map((ticket) => ticket.id) }));
const qualityFlowParity = JSON.stringify(qualityBugInflow) === JSON.stringify(flowBugInflow);
const qualityBugInflowLast4 = qualityBugInflow.slice(-4);
const flowBugInflowLast4 = flowBugInflow.slice(-4);
const percentile50 = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor((sorted.length - 1) * 0.5)] : null; };
const burnupCfdDoneMismatches = pmReport.burnup.filter((day, index) => day.completed !== pmReport.cfd[index]?.done).length;
const weeklyFlow = flowReport.weekly.slice(-13).map((bucket) => ({ label: bucket.label, date: bucket.date, inflow: bucket.inflow, outflow: bucket.outflow, reopened: bucket.reopened, reopenedEvents: bucket.reopenedEvents, cancelled: bucket.cancelled }));
const weeklyOutflowDiffs = weeklyFlow.map((bucket, index) => ({ date: bucket.date.slice(0, 10), flowOutflow: bucket.outflow, pmThroughput: pmReport.throughput.at(-(weeklyFlow.length - index))?.completedCount ?? 0, diff: bucket.outflow - (pmReport.throughput.at(-(weeklyFlow.length - index))?.completedCount ?? 0) })).filter((diff) => diff.diff !== 0);
const weeklyOutflowEqualsPmThroughput = weeklyOutflowDiffs.length === 0;
const unfinishedStages = new Set(["unknown", "backlog", "pending", "inProgress", "qc"]);
const reconciliationDiagnostics = flowReport.netMovement.filter((point) => point.reconciliationDifference !== 0).map((point) => {
  const bucket = flowReport.weekly.find((item) => item.date === point.date)!;
  const bucketStart = new Date(point.date);
  const bucketEnd = new Date(bucketStart.getTime() + 7 * 86400000);
  const rangeStart = new Date(`${pmFrom}T00:00:00+07:00`);
  const effectiveStart = new Date(Math.max(bucketStart.getTime(), rangeStart.getTime()));
  const startEnd = effectiveStart;
  const endEnd = new Date(Math.min(bucketEnd.getTime(), new Date(`${today}T00:00:00+07:00`).getTime() + 86400000));
  const unfinishedAt = (cutoff: Date) => new Set(flowWorkPackages.filter((wp) => unfinishedStages.has(flowStageOn(wp, cutoff, history) ?? "")).map((wp) => wp.id));
  const before = unfinishedAt(startEnd);
  const after = unfinishedAt(endEnd);
  const added = [...after].filter((id) => !before.has(id));
  const removed = [...before].filter((id) => !after.has(id));
  const eventIds = new Set([...bucket.tickets.inflow, ...bucket.tickets.outflow, ...bucket.tickets.reopened, ...bucket.tickets.cancelled].map((ticket) => ticket.id));
  const unexplained = [...new Set([...added, ...removed])].filter((id) => !eventIds.has(id));
  const allEventIds = [...new Set(Object.values(bucket.tickets).flat().map((ticket) => ticket.id))];
  const culprits = allEventIds.map((id) => {
    const beforeUnfinished = unfinishedAt(startEnd).has(id) ? 1 : 0;
    const afterUnfinished = unfinishedAt(endEnd).has(id) ? 1 : 0;
    const actual = afterUnfinished - beforeUnfinished;
    const expected = (bucket.tickets.inflow.some((ticket) => ticket.id === id) ? 1 : 0) - (bucket.tickets.outflow.some((ticket) => ticket.id === id) ? 1 : 0) + (bucket.tickets.reopened.some((ticket) => ticket.id === id) ? 1 : 0) - (bucket.tickets.cancelled.some((ticket) => ticket.id === id) ? 1 : 0);
    return { id, actual, expected, delta: actual - expected };
  }).filter((item) => item.delta !== 0).map((item) => ({ ...item, status: flowWorkPackages.find((wp) => wp.id === item.id)?.statusLabel ?? flowWorkPackages.find((wp) => wp.id === item.id)?.status, createdAt: flowWorkPackages.find((wp) => wp.id === item.id)?.createdAt, history: history.get(item.id) ?? [] }));
  return { date: point.date.slice(0, 10), difference: point.reconciliationDifference, added, removed, unexplained, culprits, eventTicketIds: Object.fromEntries(Object.entries(bucket.tickets).map(([key, tickets]) => [key, tickets.map((ticket) => ticket.id)])), unexplainedDetails: unexplained.map((id) => {
    const wp = flowWorkPackages.find((item) => item.id === id)!;
    const transitions = history.get(id) ?? [];
    const inBucket = transitions.filter((transition) => new Date(transition.at) >= bucketStart && new Date(transition.at) < bucketEnd);
    const createdInBucket = new Date(wp.createdAt) >= bucketStart && new Date(wp.createdAt) < bucketEnd;
    const status = (wp.statusLabel ?? wp.status).trim();
    const classification = createdInBucket && !inBucket.length ? "created directly into current status / no status transition" : inBucket.length ? "status transition not represented by event category" : "bucket-boundary or history-window timing";
    return { id, type: wp.type, status, createdAt: wp.createdAt, transitions: inBucket.map((transition) => ({ at: transition.at, status: transition.status })), classification };
  }) };
});
const agingReconciliation = flowReport.aging.length + flowReport.startNotObserved === flowReport.currentWip;
const dailyReport = (date: string) => {
  const report = computeDailyReport(allWorkPackages, [], statuses, date, null, new Date(`${date}T23:00:00+07:00`), normalized, history);
  const evidence = report.exceptions.newlyOverdue.reduce((counts, ticket) => {
    counts[ticket.deadlineEvidence ?? "current-only"]++;
    return counts;
  }, { history: 0, "current-only": 0, uncertain: 0 } as Record<string, number>);
  return {
    newlyOverdue: report.exceptions.newlyOverdue.length,
    deadlineEvidence: evidence,
    noMovement: report.exceptions.noStatusMovement.length,
    notCovered: report.exceptions.newlyOverdueNotCovered + report.exceptions.noStatusMovementNotCovered,
    notCoveredBreakdown: [...new Set(eventScopedNotCovered(report))].map((id) => allWorkPackages.find((wp) => wp.id === id)).filter(Boolean).reduce((groups, wp) => {
      const key = `${wp!.type}|${wp!.statusLabel ?? wp!.status}|${outcomeReason.get(wp!.id) ?? "not-fetched"}`;
      groups[key] = (groups[key] ?? 0) + 1;
      return groups;
    }, {} as Record<string, number>),
  };
};
const eventScopedNotCovered = (report: ReturnType<typeof computeDailyReport>) => {
  const ids = new Set(report.exceptions.newlyOverdue.filter(() => false).map((ticket) => ticket.id));
  // Coverage counters are intentionally count-only; derive the same population reason from fetch outcomes.
  for (const wp of flowWorkPackages) if (!history.has(wp.id)) ids.add(wp.id);
  return [...ids];
};
const notCoveredTargets = flowWorkPackages.filter((wp) => !(normalized.get(wp.id) ?? []).some((event) => event.kind === "status"));
const verification = { targets: notCoveredTargets.length, parseStatusTransitionsPositive: notCoveredTargets.filter((wp) => (activityStats.get(wp.id)?.transitions ?? 0) > 0).length, activityListsZeroStatusLines: notCoveredTargets.filter((wp) => (activityStats.get(wp.id)?.statusLines ?? 0) === 0).length, currentMatchesTransitionStatus: notCoveredTargets.filter((wp) => { const transitionStatus = activityStats.get(wp.id)?.transitionStatus; return Boolean(transitionStatus && transitionStatus.toLowerCase() === (wp.statusLabel ?? wp.status).toLowerCase()); }).length };
const coveredAfterNormalization = flowWorkPackages.filter((wp) => (normalized.get(wp.id) ?? []).some((event) => event.kind === "status")).length;
const recoveredPreviouslyUncovered = recoveredWorkPackages.size;
const coldWallMs = Math.round(performance.now() - coldStartedAt);
let warmRequestCount = 0;
const warmStartedAt = performance.now();
await fetchConcurrently(flowWorkPackages, async (wp) => {
  const cached = activityCache.get(wp.id);
  if (cached) return cached;
  warmRequestCount++;
  return fetchActivitiesForWorkPackage(instanceUrl, token, wp.id);
}, { concurrency: 4, retries: 0, timeoutMs: 10_000 });
const warmWallMs = Math.round(performance.now() - warmStartedAt);
const firstPass = Object.fromEntries(qualityReport.firstPass.byType.map((summary) => [summary.type, { decidedCount: summary.decidedCount, passCount: summary.passCount, returnCount: summary.returnCount, passRatePercent: summary.passRatePercent, returnRatePercent: summary.returnRatePercent, noDecisionCount: summary.noDecisionCount, immatureCount: summary.immatureCount }]));
const reopen = { matureCount: qualityReport.reopen.matureCount, reopenedCount: qualityReport.reopen.reopenedCount, ratePercent: qualityReport.reopen.ratePercent, immatureCount: qualityReport.reopen.immatureCount, windowDays: qualityReport.reopen.windowDays };
console.log(JSON.stringify({ projectId: 2145, pm90Day: { from: pmFrom, historyCoverage: { total: coverage.total, loaded: coverage.loaded, empty: coverage.empty, denied: coverage.denied, failed: coverage.failed, aborted: coverage.aborted }, burnupDays: pmReport.burnup.length, burnupCfdDoneMismatches, throughput: pmReport.throughput, weeklyFlow, weeklyOutflowEqualsPmThroughput, weeklyOutflowDiffs, completionFallbackCount: pmReport.completionFallbackCount, quality: { bugInflow: qualityBugInflowLast4, flowBugInflow: flowBugInflowLast4, flowParity: qualityFlowParity, resolvedBugInflow: qualityReport.resolvedBugInflow.slice(-4), resolvedBugCount: qualityReport.resolvedBugCount, resolutionLeadTime: qualityReport.resolutionLeadTime, cycleTime: qualityReport.cycleTime, rework: { cohortCount: qualityReport.rework.cohortCount, returnedItemCount: qualityReport.rework.returnedItemCount, ratePercent: qualityReport.rework.ratePercent, returnEventCount: qualityReport.rework.returnEventCount, frequencyPerReturnedItem: qualityReport.rework.frequencyPerReturnedItem }, firstPass, reopen, bugBacklogByPriority: qualityReport.bugBacklog.map(({ key, count }) => ({ key, count })), bugBacklogTotal: qualityReport.unfinishedBugCount }, flow: { currentWip: flowReport.currentWip, byStage: flowReport.byStage.map(({ key, count }) => ({ key, count })), startNotObserved: flowReport.startNotObserved, agingRows: flowReport.aging.length, agingReconciliation, agingFlags: Object.fromEntries(["backlog", "pending", "inProgress", "qc"].map((stage) => [stage, Object.fromEntries(["warning", "critical", "unknown"].map((flag) => [flag, flowReport.aging.filter((row) => row.stage === stage && row.agingFlag === flag).length]))])), itemAgeUnknown: flowReport.aging.filter((row) => row.itemAgeDays === null).length, timeInStatus: flowReport.timeInStatus, pendingDuration: flowReport.pendingSummary, pendingTickets: flowReport.pendingDurations.length, netMovementLast13Weeks: flowReport.netMovement.slice(-13), netMovementRange: flowReport.netMovementRange, reconciliation: { allTrue: flowReport.netMovement.every((point) => point.reconciliationDifference === 0), differences: flowReport.netMovement.filter((point) => point.reconciliationDifference !== 0).map((point) => ({ date: point.date, difference: point.reconciliationDifference })), diagnostics: reconciliationDiagnostics }, leadTime: { n: pmReport.leadTime.length, p50: percentile50(pmReport.leadTime.map((point) => point.cycleTimeDays)) }, cycleTime: { n: pmReport.cycleTime.length, p50: percentile50(pmReport.cycleTime.map((point) => point.cycleTimeDays)) }, cycleTimeExcludedCount: flowReport.cycleTimeExcludedCount }, flowLoad: { cold: { requestCount: coldRequestCount, wallMs: coldWallMs }, warm: { requestCount: warmRequestCount, wallMs: warmWallMs } } }, recoveredPreviouslyUncovered, coveredAfterNormalization, statusEvents: { normalized: normalizedStatusCount, parseStatusTransitions: parsedStatusCount, difference: normalizedStatusCount - parsedStatusCount }, today: dailyReport(today), "2026-12-09": dailyReport("2026-12-09"), verification, deadlineParseFailures }));
}

void main();
