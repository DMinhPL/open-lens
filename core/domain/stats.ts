import type {
  BurnupPoint,
  CfdPoint,
  CycleTimeExclusions,
  CycleTimePoint,
  DailyTypeTrendPoint,
  LeadTimeExclusions,
  DashboardStats,
  DateRange,
  StatusBreakdown,
  TaskBugWorkloadEntry,
  TrendGranularity,
  TrendPoint,
  ThroughputPoint,
  TypeBreakdown,
  TypeThroughput,
  WorkPackage,
  WorkloadEntry,
  WorkloadGroupBy,
} from "@/core/domain/types";
import { DUMMY_STATUS_NAMES } from "@/core/colors/status-colors";
import { getDateRangeBounds, getTrendGranularity, isWithinDateRange } from "@/core/domain/date-range";
import { addLocalDays, addLocalMonths, formatLocalDate, localDateLabel, startOfLocalDay } from "@/core/domain/local-time";
import { isCompletedStatus, resolveCompletionDate } from "@/core/domain/completion";
import { localWeekBuckets } from "@/core/domain/week-buckets";
import { isDevWorkType, toDevWorkType } from "@/core/domain/work-types";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function startOfWeek(date: Date): Date {
  const d = startOfLocalDay(date);
  const day = new Date(d.getTime() + 7 * 60 * 60 * 1000).getUTCDay();
  const diff = (day + 6) % 7; // Monday as start of week
  return addLocalDays(d, -diff);
}

function addDays(date: Date, days: number): Date {
  return addLocalDays(date, days);
}

function startOfMonth(date: Date): Date {
  const local = formatLocalDate(date);
  return new Date(`${local.slice(0, 8)}01T00:00:00+07:00`);
}

/**
 * Start of the local month `months` months from `date`'s month. Steps the local calendar: local
 * midnight on the 1st is 17:00 UTC on the previous day, so shifting its UTC month drifts to the
 * 30th/31st and stalls the trend bucket loop.
 */
function addMonths(date: Date, months: number): Date {
  return addLocalMonths(startOfMonth(date), months);
}

function startOfQuarter(date: Date): Date {
  const local = formatLocalDate(date);
  const month = Number(local.slice(5, 7)) - 1;
  return new Date(`${local.slice(0, 5)}${String(Math.floor(month / 3) * 3 + 1).padStart(2, "0")}-01T00:00:00+07:00`);
}

function addQuarters(date: Date, quarters: number): Date {
  return addMonths(date, quarters * 3);
}


/**
 * Determines if a work package is completed.
 * A work package is considered completed if:
 * - It has 100% progress and status is "done", OR
 * - Status is "done", "developed", "confirmed", or "closed"
 * @param {WorkPackage} wp - The work package to check
 * @returns {boolean} True if the work package is completed, false otherwise
 */
import { computeFlowSnapshots } from "@/core/domain/flow";
import type { StatusHistoryById } from "@/core/domain/types";
export function isWorkPackageCompleted(wp: WorkPackage): boolean {
  return isCompletedStatus(wp.statusLabel);
}

/**
 * Counts the number of completed work packages within a date range.
 * @param {WorkPackage[]} workPackages - Array of work packages to filter
 * @param {Date} start - Start date (inclusive)
 * @param {Date} end - End date (exclusive)
 * @returns {number} Count of completed work packages in the range
 */
function closedInRange(workPackages: WorkPackage[], start: Date, end: Date, history: StatusHistoryById = new Map()): number {
  const res = workPackages.filter((wp) => {
    const completedAt = new Date(resolveCompletionDate(wp, history).at);
    return completedAt >= start && completedAt < end && isWorkPackageCompleted(wp);
  });
  return res.length;
}

export function countCompletedSince(workPackages: WorkPackage[], since: Date, history: StatusHistoryById = new Map()): number {
  return closedInRange(workPackages, since, new Date(), history);
}

export function computeWeeklyTrend(workPackages: WorkPackage[], numWeeks = 12): TrendPoint[] {
  const now = new Date();
  const currentWeekStart = startOfWeek(now);
  const points: TrendPoint[] = [];

  for (let i = numWeeks - 1; i >= 0; i--) {
    const weekStart = addDays(currentWeekStart, -7 * i);
    const weekEnd = addDays(weekStart, 7);
    points.push({
      label: localDateLabel(weekStart),
      periodStart: weekStart.toISOString(),
      completed: closedInRange(workPackages, weekStart, weekEnd),
    });
  }

  return points;
}

const TREND_BUCKETS: Record<
  TrendGranularity,
  { startOf: (date: Date) => Date; next: (date: Date) => Date; label: (date: Date) => string }
> = {
  week: {
    startOf: startOfWeek,
    next: (date) => addDays(date, 7),
    label: (date) => localDateLabel(date),
  },
  month: {
    startOf: startOfMonth,
    next: (date) => addMonths(date, 1),
    label: (date) => date.toLocaleString("en-US", { month: "short", year: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }),
  },
  quarter: {
    startOf: startOfQuarter,
    next: (date) => addQuarters(date, 1),
    label: (date) => { const local = formatLocalDate(date); return `Q${Math.floor((Number(local.slice(5, 7)) - 1) / 3) + 1} ${local.slice(0, 4)}`; },
  },
};

/**
 * Completed tickets per week/month/quarter across the selected range; the bucket size comes from
 * the range length (see `getTrendGranularity`). Edge buckets are clipped to the range, so a
 * partial first or last bucket only counts completions inside the range; such buckets, and the one
 * still in progress, are flagged `partial`.
 *
 * Each ticket is dated by its verified completion (start of the final completed run in `history`),
 * falling back to closedAt/updatedAt only when there is no history for it (C3, decision D3).
 */
export function computeTrend(
  workPackages: WorkPackage[],
  range: DateRange,
  history: StatusHistoryById = new Map(),
  now: Date = new Date(),
): TrendPoint[] {
  const { start, end } = getDateRangeBounds(range);
  const bucket = TREND_BUCKETS[getTrendGranularity(range)];
  const points: TrendPoint[] = [];

  for (let bucketStart = bucket.startOf(start); bucketStart < end; bucketStart = bucket.next(bucketStart)) {
    const bucketEnd = bucket.next(bucketStart);
    points.push({
      label: bucket.label(bucketStart),
      periodStart: bucketStart.toISOString(),
      completed: closedInRange(
        workPackages,
        bucketStart < start ? start : bucketStart,
        bucketEnd > end ? end : bucketEnd,
        history,
      ),
      partial: bucketStart < start || bucketEnd > end || bucketEnd > now,
    });
  }

  return points;
}

export function computeStatusBreakdown(
  workPackages: WorkPackage[],
  statusNames: string[] = DUMMY_STATUS_NAMES,
): StatusBreakdown[] {
  const counts = new Map<string, number>();
  for (const wp of workPackages) {
    const status = wp.statusLabel || wp.status;
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const listed = statusNames.map((status) => ({
    status,
    count: counts.get(status) ?? 0,
  }));
  // Statuses missing from the catalog are appended, not dropped, so the slices add up to every ticket (L7).
  const known = new Set(statusNames);
  const unlisted = [...counts.entries()]
    .filter(([status]) => !known.has(status))
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .map(([status, count]) => ({ status, count }));
  return [...listed, ...unlisted];
}

export function computeWorkload(
  workPackages: WorkPackage[],
  groupBy: WorkloadGroupBy,
  initialKeys: Iterable<string> = [],
): WorkloadEntry[] {
  const counts = new Map<string, number>();
  for (const key of initialKeys) {
    if (key) counts.set(key, 0);
  }
  for (const wp of workPackages) {
    const key = wp[groupBy];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

/** Counts only open-workload types shown by the workload chart, preserving zero-count seeded members. */
export function computeTaskBugWorkload(
  workPackages: WorkPackage[],
  groupBy: WorkloadGroupBy,
  initialKeys: Iterable<string> = [],
): TaskBugWorkloadEntry[] {
  const counts = new Map<string, TaskBugWorkloadEntry>();
  for (const key of initialKeys) {
    if (key) counts.set(key, { key, taskCount: 0, bugCount: 0, feedbackCount: 0 });
  }

  for (const workPackage of workPackages) {
    const type = toDevWorkType(workPackage.type);
    if (!type) continue;

    const key = workPackage[groupBy];
    const entry = counts.get(key) ?? { key, taskCount: 0, bugCount: 0, feedbackCount: 0 };
    if (type === "Task") entry.taskCount += 1;
    else if (type === "Bug") entry.bugCount += 1;
    else entry.feedbackCount += 1;
    counts.set(key, entry);
  }

  return Array.from(counts.values()).sort(
    (a, b) => b.taskCount + b.bugCount + b.feedbackCount - (a.taskCount + a.bugCount + a.feedbackCount) || a.key.localeCompare(b.key),
  );
}

/**
 * Groups work packages by their `type` (Bug, Task, User Story, ...), sorted by count desc.
 * Unlike statuses, types aren't fetched from a separate catalog endpoint, so the list of
 * types is derived directly from the data instead of a fixed reference list.
 */
export function computeTypeBreakdown(workPackages: WorkPackage[]): TypeBreakdown[] {
  const counts = new Map<string, number>();
  for (const wp of workPackages) {
    counts.set(wp.type, (counts.get(wp.type) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Daily Asia/Ho_Chi_Minh count of tickets created per type, for the last `numDays` days including today.
 * Granularity is always daily regardless of the selected date range, since
 * spotting a day where tickets pile up requires day-level resolution.
 */
export function computeDailyTypeTrend(workPackages: WorkPackage[], numDays = 14): DailyTypeTrendPoint[] {
  const today = startOfLocalDay(new Date());
  const points: DailyTypeTrendPoint[] = [];

  for (let i = numDays - 1; i >= 0; i--) {
    const dayStart = addDays(today, -i);
    const dayEnd = addDays(dayStart, 1);
    const byType: Record<string, number> = {};

    for (const wp of workPackages) {
      const created = new Date(wp.createdAt);
      if (created >= dayStart && created < dayEnd) {
        byType[wp.type] = (byType[wp.type] ?? 0) + 1;
      }
    }

    points.push({
      label: localDateLabel(dayStart),
      date: dayStart.toISOString(),
      byType,
    });
  }

  return points;
}

/**
 * Per-type throughput (created vs. completed) within the selected date range, reusing the
 * same inclusive-day semantics as `isWithinDateRange` elsewhere in the app.
 */
export function computeTypeThroughput(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById = new Map()): TypeThroughput[] {
  const created = new Map<string, number>();
  const completed = new Map<string, number>();

  for (const wp of workPackages) {
    if (isWithinDateRange(wp.createdAt, range)) {
      created.set(wp.type, (created.get(wp.type) ?? 0) + 1);
    }
    if (isWorkPackageCompleted(wp) && isWithinDateRange(resolveCompletionDate(wp, history).at, range)) {
      completed.set(wp.type, (completed.get(wp.type) ?? 0) + 1);
    }
  }

  const types = new Set([...created.keys(), ...completed.keys()]);
  return Array.from(types)
    .map((type) => ({ type, created: created.get(type) ?? 0, completed: completed.get(type) ?? 0 }))
    .sort((a, b) => b.created + b.completed - (a.created + a.completed));
}

/**
 * Burnup series for Task/Bug tickets: cumulative scope (created) vs. cumulative completed
 * (Done), sampled daily across the selected range (capped at today).
 */
export function computeBurnup(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById = new Map()): BurnupPoint[] {
  return computeFlowSnapshots(workPackages, range, history).map(({ date, counts }) => ({
    label: localDateLabel(date),
    date: date.toISOString(),
    completed: counts.done,
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
  }));
}

/** Cumulative flow uses the same daily snapshots as Burnup. */
export function computeCumulativeFlow(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById = new Map()): CfdPoint[] {
  return computeFlowSnapshots(workPackages, range, history).map(({ date, counts }) => ({
    label: localDateLabel(date),
    date: date.toISOString(),
    ...counts,
  }));
}

/**
 * Completed Task/Bug tickets per Monday-start local calendar week (decision D4), the same weeks as
 * Flow Analytics. Weeks clipped by the range, or still in progress, are flagged `partial`.
 */
export function computeWeeklyThroughput(
  workPackages: WorkPackage[],
  range: DateRange,
  history: StatusHistoryById = new Map(),
  now: Date = new Date(),
): ThroughputPoint[] {
  const relevant = workPackages.filter((wp) => isDevWorkType(wp.type));
  return localWeekBuckets(range, now).map((week) => ({
    label: localDateLabel(week.start),
    date: week.start.toISOString(),
    completedCount: closedInRange(relevant, week.from, week.to, history),
    partial: week.partial,
  }));
}

function daysBetween(start: Date, end: Date): number {
  return Math.max(0, signedDaysBetween(start, end));
}

/** Calendar days to one decimal, keeping the sign so a completion before its start can be detected (L4). */
function signedDaysBetween(start: Date, end: Date): number {
  return Math.round(((end.getTime() - start.getTime()) / MS_PER_DAY) * 10) / 10;
}

/**
 * Lead time for the Project Manager report: creation → verified completion (start of the final
 * completed run in status history), Task/Bug completed in the range. A completion date that is only
 * estimated (no history: closedAt/updatedAt) is left out and counted, as is a completion before
 * creation (decision D6, L2, L4).
 */
export function computeLeadTime(
  workPackages: WorkPackage[],
  range: DateRange,
  history: StatusHistoryById = new Map(),
): { points: CycleTimePoint[]; exclusions: LeadTimeExclusions } {
  const points: CycleTimePoint[] = [];
  const exclusions: LeadTimeExclusions = { estimatedCompletion: 0, negativeDuration: 0 };
  for (const wp of workPackages) {
    if (!isDevWorkType(wp.type) || !isWorkPackageCompleted(wp)) continue;
    const resolution = resolveCompletionDate(wp, history);
    if (!isWithinDateRange(resolution.at, range)) continue;
    if (resolution.source !== "history") { exclusions.estimatedCompletion++; continue; }
    const days = signedDaysBetween(new Date(wp.createdAt), new Date(resolution.at));
    if (days < 0) { exclusions.negativeDuration++; continue; }
    points.push({ id: wp.id, label: wp.subject || `#${wp.id}`, completedDate: resolution.at, cycleTimeDays: days, type: wp.type, statusLabel: wp.statusLabel, assignee: wp.assignee, project: wp.project, createdAt: wp.createdAt });
  }
  return { points: points.sort((a, b) => a.completedDate.localeCompare(b.completedDate)), exclusions };
}

/** Task/Bug completed in the range whose completion date is estimated because there is no status history (C5). */
export function countEstimatedCompletions(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById = new Map()): number {
  return workPackages.filter((wp) => {
    if (!isDevWorkType(wp.type) || !isWorkPackageCompleted(wp)) return false;
    const resolution = resolveCompletionDate(wp, history);
    return resolution.source === "fallback" && isWithinDateRange(resolution.at, range);
  }).length;
}

/** Cycle time is an approximation from creation to close, not true time-in-status. */
export function computeCycleTime(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById = new Map()): CycleTimePoint[] {
  return workPackages
    .filter(
      (wp) =>
        (isDevWorkType(wp.type)) &&
        isWorkPackageCompleted(wp) &&
        isWithinDateRange(resolveCompletionDate(wp, history).at, range),
    )
    .map((wp) => {
      const completedDate = resolveCompletionDate(wp, history).at;
      return {
        id: wp.id,
        label: wp.subject || `#${wp.id}`,
        completedDate,
        cycleTimeDays: daysBetween(new Date(wp.createdAt), new Date(completedDate)),
        type: wp.type,
        statusLabel: wp.statusLabel,
        assignee: wp.assignee,
        project: wp.project,
        createdAt: wp.createdAt,
      };
    })
    .sort((a, b) => a.completedDate.localeCompare(b.completedDate));
}

/** True cycle time: first observed In Progress transition to the final uninterrupted completion run. */
export function computeLifecycleCycleTime(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById = new Map()): { points: CycleTimePoint[]; excludedCount: number; exclusions: CycleTimeExclusions } {
  const points: CycleTimePoint[] = [];
  let excludedCount = 0;
  // excludedCount stays the total; the breakdown says why each ticket is missing (L1, L4).
  const exclusions: CycleTimeExclusions = { noObservedStart: 0, estimatedCompletion: 0, negativeDuration: 0 };
  for (const wp of workPackages) {
    if (!isDevWorkType(wp.type) || !isWorkPackageCompleted(wp)) continue;
    const resolution = resolveCompletionDate(wp, history);
    if (!isWithinDateRange(resolution.at, range)) continue;
    const startedAt = [...(history.get(wp.id) ?? [])]
      .filter((transition) => transition.status.trim().toLowerCase() === "in progress")
      .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())[0]?.at;
    if (resolution.source !== "history") { excludedCount++; exclusions.estimatedCompletion++; continue; }
    if (!startedAt) { excludedCount++; exclusions.noObservedStart++; continue; }
    const days = signedDaysBetween(new Date(startedAt), new Date(resolution.at));
    if (days < 0) { excludedCount++; exclusions.negativeDuration++; continue; }
    points.push({ id: wp.id, label: wp.subject || `#${wp.id}`, completedDate: resolution.at, cycleTimeDays: days, type: wp.type, statusLabel: wp.statusLabel, assignee: wp.assignee, project: wp.project, createdAt: wp.createdAt });
  }
  return { points: points.sort((a, b) => a.completedDate.localeCompare(b.completedDate)), excludedCount, exclusions };
}

/** Open (non-Closed) tickets whose `updatedAt` is older than `thresholdDays`, oldest first. */
export function countStuckTickets(workPackages: WorkPackage[], thresholdDays = 2): WorkPackage[] {
  const threshold = addDays(new Date(), -thresholdDays);
  return workPackages
    .filter((wp) => wp.statusLabel !== "Done" && wp.statusLabel !== "Cancelled" && wp.statusLabel !== "Closed" && new Date(wp.updatedAt) < threshold)
    .sort((a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime());
}

export function computeDashboardStats(workPackages: WorkPackage[]): DashboardStats {
  const now = new Date();
  const weekAgo = addDays(now, -7);
  const monthAgo = addMonths(now, -1);
  const quarterAgo = addQuarters(now, -1);

  const recent = [...workPackages]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 10);

  return {
    completedThisWeek: countCompletedSince(workPackages, weekAgo),
    completedThisMonth: countCompletedSince(workPackages, monthAgo),
    completedThisQuarter: countCompletedSince(workPackages, quarterAgo),
    openCount: workPackages.filter((wp) => wp.status !== "Closed").length,
    trend: computeWeeklyTrend(workPackages),
    statusBreakdown: computeStatusBreakdown(workPackages),
    recent,
  };
}
