import { CFD_EXCLUDED_STATUS_SET, getCfdStage, type CfdStage } from "@/core/domain/cfd-stages";
import { computeFlowSnapshots } from "@/core/domain/flow";
import { isCompletedStatus } from "@/core/domain/completion";
import { stageAge, stageResidence, stageTransitions } from "@/core/domain/lifecycle";
import { computeLifecycleCycleTime } from "@/core/domain/stats";
import { resolveCompletionDate } from "@/core/domain/completion";
import { addLocalDays, formatLocalDate, localDateStart } from "@/core/domain/local-time";
import type { AgingFlag, DateRange, FlowAgingRow, FlowHistoryCoverage, FlowNetMovementPoint, FlowPendingDuration, FlowPendingSummary, FlowResidenceSummary, FlowWeeklyBucket, MemberTicketRef, StatusHistoryById, WorkPackage } from "@/core/domain/types";

export const AGING_WARNING_DAYS = 7;
export const AGING_CRITICAL_DAYS = 14;
export const LOW_CONFIDENCE_SAMPLE_SIZE = 5;
export const PERCENTILE_METHOD = "nearest-rank" as const;
export const FLOW_WORK_PACKAGE_TYPES = ["Task", "Bug"] as const;
export function isFlowWorkPackage(workPackage: WorkPackage): boolean {
  return (FLOW_WORK_PACKAGE_TYPES as readonly string[]).includes(workPackage.type);
}

export interface FlowSegment { key: string; count: number; tickets: MemberTicketRef[]; }
export interface FlowReport {
  currentWip: number;
  byStage: FlowSegment[];
  byAssignee: FlowSegment[];
  startNotObserved: number;
  /** The tickets behind `startNotObserved`. */
  startNotObservedTickets: MemberTicketRef[];
  userStoriesNotCovered: number;
  /** The tickets behind `userStoriesNotCovered`. */
  userStoryTickets: MemberTicketRef[];
  historyCoverage?: FlowHistoryCoverage;
  aging: FlowAgingRow[];
  agingByStage: FlowSegment[];
  timeInStatus: FlowResidenceSummary[];
  pendingDurations: FlowPendingDuration[];
  pendingSummary: FlowPendingSummary[];
  netMovement: FlowNetMovementPoint[];
  netMovementRange: FlowNetMovementPoint;
  weekly: FlowWeeklyBucket[];
  cycleTime: ReturnType<typeof computeLifecycleCycleTime>["points"];
  cycleTimeExcludedCount: number;
  asOf: string;
  generatedAt: string;
}

function ref(wp: WorkPackage): MemberTicketRef {
  return { id: wp.id, subject: wp.subject, type: wp.type, status: wp.statusLabel ?? wp.status, deadline: wp.derivedDueDate ?? wp.dueDate ?? null, typeColumn: wp.type.toLowerCase() === "task" ? "task" : "bug", statusColumn: "active", overdue: false };
}

export function computeFlowReport(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById, historyCoverage?: FlowHistoryCoverage, options: { asOf?: string; warningDays?: number; criticalDays?: number } = {}): FlowReport {
  const asOf = options.asOf ?? new Date().toISOString();
  const warningDays = options.warningDays ?? AGING_WARNING_DAYS;
  const criticalDays = options.criticalDays ?? AGING_CRITICAL_DAYS;
  const taskBugs = workPackages.filter((wp) => wp.type === "Task" || wp.type === "Bug");
  const lifecycleCycleTime = computeLifecycleCycleTime(taskBugs, range, history);
  const userStoryTickets = workPackages.filter((wp) => wp.type === "User Story").map(ref);
  const stage = new Map<string, MemberTicketRef[]>();
  const assignee = new Map<string, MemberTicketRef[]>();
  const startNotObservedTickets: MemberTicketRef[] = [];
  const aging: FlowAgingRow[] = [];
  const residenceSamples = new Map<string, number[]>();
  const residenceTickets = new Map<string, MemberTicketRef[]>();
  const pendingDurations: FlowPendingDuration[] = [];
  const excluded = new Map<string, { noHistory: number; unknown: number }>();
  const flag = (days: number | null): AgingFlag => days === null ? "unknown" : days >= criticalDays ? "critical" : days >= warningDays ? "warning" : "ok";
  // Nearest-rank percentile: sort ascending, then select rank ceil(p*n).
  const percentile = (values: number[], p: number) => { if (!values.length) return null; const sorted = [...values].sort((a, b) => a - b); return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)]; };
  for (const wp of taskBugs) {
    const transitions = history.get(wp.id) ?? [];
    const stageHistory = stageTransitions(transitions.map((t) => ({ wpId: wp.id, occurredAt: t.at, kind: "status" as const, after: t.status, before: null, activityId: 0, version: 0, actor: { state: "unknown" as const }, provenance: { source: "activity-raw-text" as const, mappingVersion: "flow" } })), wp.id);
    for (const type of [wp.type as "Task" | "Bug"]) {
      if (type !== "Task" && type !== "Bug") continue;
      const key = `${type}`;
      if (!excluded.has(key)) excluded.set(key, { noHistory: 0, unknown: 0 });
      const bucket = excluded.get(key)!;
      if (!transitions.length) bucket.noHistory++;
      else if (!stageHistory.length) bucket.unknown++;
      for (const stage of ["backlog", "pending", "inProgress", "qc"] as const) {
        if (!stageHistory.some((transition) => transition.stage === stage)) continue;
        // Sample only tickets that spent time in the stage inside the range: a stay that ended before
        // the range would add a 0 and pull P50/P85 down (same rule as pendingDurations below).
        const residence = stageResidence(stageHistory, stage, asOf, range);
        if (residence <= 0) continue;
        const sampleKey = `${type}:${stage}`;
        const values = residenceSamples.get(sampleKey) ?? [];
        values.push(residence);
        residenceSamples.set(sampleKey, values);
        residenceTickets.set(sampleKey, [...(residenceTickets.get(sampleKey) ?? []), ref(wp)]);
      }
      const pendingDays = stageResidence(stageHistory, "pending", asOf, range);
      if (pendingDays > 0) pendingDurations.push({ ticket: ref(wp), type: wp.type as "Task" | "Bug", pendingDays });
    }
    const started = transitions.some((t) => getCfdStage(t.status) === "inProgress");
    const currentStatus = (wp.statusLabel ?? wp.status).trim().toLowerCase();
    const currentStage = getCfdStage(wp.statusLabel ?? wp.status);
    if (!started) {
      if (currentStage === "inProgress" || currentStage === "pending" || currentStage === "qc") startNotObservedTickets.push(ref(wp));
      continue;
    }
    if (isCompletedStatus(wp.statusLabel) || CFD_EXCLUDED_STATUS_SET.has(currentStatus) || !currentStage || currentStage === "done") continue;
    const ticket = ref(wp);
    const stageKey = currentStage as CfdStage;
    const currentTransitions = stageHistory.filter((transition) => transition.stage === stageKey);
    const stageAgeDays = stageAge(currentTransitions, asOf);
    const firstStarted = [...stageHistory].sort((a, b) => a.at.localeCompare(b.at)).find((transition) => transition.stage === "inProgress");
    const itemAgeDays = firstStarted ? Math.max(0, Math.round((new Date(asOf).getTime() - new Date(firstStarted.at).getTime()) / (24 * 60 * 60 * 1000) * 10) / 10) : null;
    stage.set(stageKey, [...(stage.get(stageKey) ?? []), ticket]);
    const owner = wp.assignee?.trim() || "Unassigned";
    assignee.set(owner, [...(assignee.get(owner) ?? []), ticket]);
    aging.push({ ...ticket, stage: stageKey, stageAgeDays, itemAgeDays, assignee: owner, agingFlag: flag(stageAgeDays) });
  }
  const segments = (values: Map<string, MemberTicketRef[]>): FlowSegment[] => [...values.entries()].map(([key, tickets]) => ({ key, count: tickets.length, tickets })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const timeInStatus: FlowResidenceSummary[] = [];
  for (const type of ["Task", "Bug"] as const) for (const stage of ["backlog", "pending", "inProgress", "qc"] as const) {
    const values = residenceSamples.get(`${type}:${stage}`) ?? [];
    const x = excluded.get(type) ?? { noHistory: 0, unknown: 0 };
    timeInStatus.push({ stage, type, medianDays: percentile(values, 0.5), p85Days: percentile(values, 0.85), n: values.length, excludedNoHistory: x.noHistory, excludedUnknownInitialState: x.unknown, lowConfidence: values.length < LOW_CONFIDENCE_SAMPLE_SIZE, tickets: residenceTickets.get(`${type}:${stage}`) ?? [] });
  }
  const pendingSummary: FlowPendingSummary[] = (["Task", "Bug"] as const).map((type) => {
    const values = pendingDurations.filter((row) => row.type === type).map((row) => row.pendingDays);
    return { type, medianDays: percentile(values, 0.5), p85Days: percentile(values, 0.85), n: values.length, lowConfidence: values.length < LOW_CONFIDENCE_SAMPLE_SIZE };
  });
  const rangeStart = localDateStart(range.from)!;
  const rangeEnd = addLocalDays(localDateStart(range.to)!, 1);
  const monday = (date: Date) => addLocalDays(date, -((new Date(date.getTime() + 7 * 60 * 60 * 1000).getUTCDay() + 6) % 7));
  const snapshots = computeFlowSnapshots(taskBugs, range, history);
  const unfinished = (counts: Record<string, number>) => ["unmapped", "backlog", "pending", "inProgress", "qc", "unknown"].reduce((sum, stage) => sum + (counts[stage] ?? 0), 0);
  const weekly: FlowWeeklyBucket[] = [];
  const netMovement: FlowNetMovementPoint[] = [];
  for (let bucketStart = monday(rangeStart); bucketStart < rangeEnd; bucketStart = addLocalDays(bucketStart, 7)) {
    const bucketEnd = addLocalDays(bucketStart, 7);
    const partial = bucketStart < rangeStart || bucketEnd > rangeEnd;
    const inBucket = (at: string) => { const t = new Date(at).getTime(); return t >= Math.max(bucketStart.getTime(), rangeStart.getTime()) && t < Math.min(bucketEnd.getTime(), rangeEnd.getTime()); };
    const lists = { inflow: [] as MemberTicketRef[], outflow: [] as MemberTicketRef[], reopened: [] as MemberTicketRef[], cancelled: [] as MemberTicketRef[] };
    let reopenedEvents = 0;
    let cancelledFromUnfinished = 0;
    for (const wp of taskBugs) {
      const transitions = history.get(wp.id) ?? [];
      if (inBucket(wp.createdAt)) lists.inflow.push({ ...ref(wp), eventAt: wp.createdAt });
      const completion = resolveCompletionDate(wp, history);
      if (isCompletedStatus(wp.statusLabel) && inBucket(completion.at)) lists.outflow.push({ ...ref(wp), eventAt: completion.at });
      const orderedTransitions = [...transitions].sort((a, b) => a.at.localeCompare(b.at));
      for (let transitionIndex = 0; transitionIndex < orderedTransitions.length; transitionIndex++) {
        const transition = orderedTransitions[transitionIndex];
        const before = orderedTransitions[transitionIndex - 1]?.status.trim().toLowerCase() ?? ""; const after = transition.status.trim().toLowerCase();
        if (inBucket(transition.at) && ["done", "developed", "confirmed", "closed"].includes(before) && !["done", "developed", "confirmed", "closed", "cancelled", "rejected"].includes(after)) { reopenedEvents++; lists.reopened.push({ ...ref(wp), eventAt: transition.at }); }
        if (inBucket(transition.at) && ["cancelled", "rejected"].includes(after)) {
          lists.cancelled.push({ ...ref(wp), eventAt: transition.at });
          if (["backlog", "pending", "in progress", "inprogress", "qc", "open", "new"].includes(before)) cancelledFromUnfinished++;
        }
      }
    }
    for (const key of Object.keys(lists) as (keyof typeof lists)[]) lists[key] = [...new Map(lists[key].map((ticket) => [ticket.id, ticket])).values()];
    const bucketSnapshots = snapshots.filter((snapshot) => snapshot.date >= bucketStart && snapshot.date < bucketEnd);
    const previous = weekly.at(-1);
    const unfinishedStart = previous?.unfinishedEnd ?? unfinished(bucketSnapshots[0]?.counts ?? {});
    const unfinishedEnd = unfinished(bucketSnapshots.at(-1)?.counts ?? {});
    const netMovementValue = unfinishedEnd - unfinishedStart;
    const reconciliation = lists.inflow.length - lists.outflow.length + lists.reopened.length - cancelledFromUnfinished;
    const reconciliationDifference = netMovementValue - reconciliation;
    const dataQualityWarning = reconciliationDifference === 0 ? null : `Data-quality warning: CFD net ${netMovementValue} differs from event reconciliation ${reconciliation} by ${reconciliationDifference}.`;
    const point = { label: `${formatLocalDate(bucketStart)}${partial ? " (partial)" : ""}`, date: bucketStart.toISOString(), partial, unfinishedStart, unfinishedEnd, netMovement: netMovementValue, inflow: lists.inflow.length, outflow: lists.outflow.length, reopened: lists.reopened.length, reopenedEvents, cancelledFromUnfinished, reconciliation, reconciliationDifference, dataQualityWarning };
    netMovement.push(point);
    weekly.push({ ...point, cancelled: lists.cancelled.length, tickets: lists });
  }
  const first = netMovement[0];
  const last = netMovement.at(-1) ?? { unfinishedStart: 0, unfinishedEnd: 0, netMovement: 0, inflow: 0, outflow: 0, reopened: 0, cancelledFromUnfinished: 0, reconciliation: 0, reconciliationDifference: 0, dataQualityWarning: null, label: "", date: "", partial: false };
  const netMovementRange: FlowNetMovementPoint = { ...last, label: "Selected range", date: rangeStart.toISOString(), unfinishedStart: first?.unfinishedStart ?? 0, netMovement: (last.unfinishedEnd ?? 0) - (first?.unfinishedStart ?? 0), partial: false };
  const agingByStage = segments(new Map([...stage.keys()].map((key) => [key, aging.filter((row) => row.stage === key)])));
  // WIP is the reconciled visible population: aging rows plus tickets whose start
  // was not observed. Unknown/unmapped statuses are not silently added to WIP.
  const startNotObserved = startNotObservedTickets.length;
  const currentWip = aging.length + startNotObserved;
  return { currentWip, byStage: segments(stage), byAssignee: segments(assignee), startNotObserved, startNotObservedTickets, userStoriesNotCovered: userStoryTickets.length, userStoryTickets, historyCoverage, aging, agingByStage, timeInStatus, pendingDurations, pendingSummary, netMovement, netMovementRange, weekly, cycleTime: lifecycleCycleTime.points, cycleTimeExcludedCount: lifecycleCycleTime.excludedCount, asOf, generatedAt: new Date().toISOString() };
}
