import { getCfdStage } from "@/core/domain/cfd-stages";
import { getStatusGroup, canBeOverdue, type StatusGroup } from "@/core/domain/status-groups";
import { toMemberTicketRef } from "@/core/domain/pm-stats";
import { effectiveDeadline, formatLocalDate, localDateStart } from "@/core/domain/local-time";
import { getDeadlineUrgency } from "@/core/domain/work-package-filters";
import type { FlowReport } from "@/core/domain/flow-report";
import type { MemberTicketRef, OpenProjectStatus, PriorityLoadRow, WorkPackage, WorkloadAgingMember } from "@/core/domain/types";

export interface WorkloadCount { key: string; count: number; tickets: MemberTicketRef[]; }
export interface WorkloadReport {
  total: number;
  byType: WorkloadCount[];
  byAssignee: WorkloadCount[];
  otherTypes: WorkloadCount;
  unmappedStatuses: WorkloadCount;
}

export interface ExtendedWorkloadReport extends WorkloadReport {
  agingByMember: WorkloadAgingMember[];
  priorityLoad: PriorityLoadRow[];
  asOf: string;
  unassigned: UnassignedWorkload;
  estimateCoverage: EstimateCoverage;
  remainingEffort: RemainingEffort;
}

export interface UnassignedWorkload { total: number; committed: WorkloadCount; plannedBacklog: WorkloadCount; other: WorkloadCount; }
export interface EstimateCoverageByType { type: string; known: number; eligible: number; percent: number | null; }
export interface EstimateCoverage { known: number; eligible: number; percent: number | null; byType: EstimateCoverageByType[]; }
export interface RemainingEffortByType { type: string; knownHours: number; knownCount: number; }
export interface RemainingEffort { knownHours: number; knownCount: number; eligibleCount: number; byType: RemainingEffortByType[]; }

const INCLUDED_GROUPS = new Set<StatusGroup>(["open", "pending", "inProgress", "review"]);
const KNOWN_STATUS_NAMES = new Set(["open", "new", "pending", "in progress", "inprogress", "resolved", "in review", "testing", "closed", "done", "developed", "cancelled", "rejected"]);

function isPopulationItem(wp: WorkPackage, statuses: OpenProjectStatus[] | null | undefined): boolean {
  const group = getStatusGroup(wp.statusLabel ?? wp.status, statuses);
  const type = wp.type.trim().toLowerCase();
  return INCLUDED_GROUPS.has(group) && isMappedStatus(wp, statuses) && (type === "task" || type === "bug" || type === "user story");
}

function typeLabel(wp: WorkPackage): string {
  const type = wp.type.trim().toLowerCase();
  return type === "user story" ? "User Story" : type[0].toUpperCase() + type.slice(1);
}

function leafPopulation(workPackages: WorkPackage[], statuses: OpenProjectStatus[] | null | undefined): WorkPackage[] {
  const population = workPackages.filter((wp) => isPopulationItem(wp, statuses));
  const parentIds = new Set(population.map((wp) => wp.parentId).filter((id): id is number => id !== undefined));
  return population.filter((wp) => !parentIds.has(wp.id));
}

function itemEstimate(wp: WorkPackage): number | undefined { return wp.estimatedHours ?? wp.derivedEstimatedHours; }

function computeEstimateData(workPackages: WorkPackage[], statuses: OpenProjectStatus[] | null | undefined): { coverage: EstimateCoverage; remaining: RemainingEffort } {
  const leaves = leafPopulation(workPackages, statuses);
  const byType = new Map<string, { known: number; eligible: number; knownHours: number; knownCount: number }>();
  let known = 0; let eligible = 0; let knownHours = 0; let knownCount = 0;
  for (const wp of leaves) {
    const type = typeLabel(wp); const row = byType.get(type) ?? { known: 0, eligible: 0, knownHours: 0, knownCount: 0 }; row.eligible += 1; eligible += 1;
    const estimate = itemEstimate(wp); if (estimate === undefined) { byType.set(type, row); continue; }
    row.known += 1; known += 1;
    const explicitRemaining = wp.remainingHours;
    const remaining = explicitRemaining !== undefined ? explicitRemaining : wp.spentHours !== undefined && wp.spentHours < estimate ? estimate - wp.spentHours : undefined;
    if (remaining !== undefined) { row.knownHours += remaining; row.knownCount += 1; knownHours += remaining; knownCount += 1; }
    byType.set(type, row);
  }
  const rows = [...byType.entries()].sort(([a], [b]) => a.localeCompare(b));
  return {
    coverage: { known, eligible, percent: eligible ? (known / eligible) * 100 : null, byType: rows.map(([type, row]) => ({ type, known: row.known, eligible: row.eligible, percent: row.eligible ? (row.known / row.eligible) * 100 : null })) },
    remaining: { knownHours, knownCount, eligibleCount: known, byType: rows.map(([type, row]) => ({ type, knownHours: row.knownHours, knownCount: row.knownCount })) },
  };
}

function computeUnassigned(workPackages: WorkPackage[], statuses: OpenProjectStatus[] | null | undefined): UnassignedWorkload {
  const buckets = new Map<string, MemberTicketRef[]>();
  for (const wp of workPackages) {
    const assignee = wp.assignee?.trim().toLowerCase();
    if (!isPopulationItem(wp, statuses) || (assignee && assignee !== "unassigned")) continue;
    const stage = getCfdStage(wp.statusLabel ?? wp.status);
    const bucket = effectiveDeadline(wp) || stage === "inProgress" || stage === "qc" ? "committed" : stage === "backlog" ? "plannedBacklog" : "other";
    buckets.set(bucket, [...(buckets.get(bucket) ?? []), toMemberTicketRef(wp, statuses)]);
  }
  const make = (key: string, label: string): WorkloadCount => { const tickets = buckets.get(key) ?? []; return { key: label, count: tickets.length, tickets }; };
  const committed = make("committed", "Committed"); const plannedBacklog = make("plannedBacklog", "Planned backlog"); const other = make("other", "Other unassigned");
  return { total: committed.count + plannedBacklog.count + other.count, committed, plannedBacklog, other };
}

function isMappedStatus(wp: WorkPackage, statuses: OpenProjectStatus[] | null | undefined): boolean {
  const name = (wp.statusLabel ?? wp.status).trim().toLowerCase();
  return Boolean(statuses?.some((status) => status.name.trim().toLowerCase() === name)) || KNOWN_STATUS_NAMES.has(name) || getCfdStage(name) !== undefined;
}

export function computeAllTypeRemaining(workPackages: WorkPackage[], statuses: OpenProjectStatus[] | null | undefined): WorkloadReport {
  const byType = new Map<string, MemberTicketRef[]>();
  const byAssignee = new Map<string, MemberTicketRef[]>();
  const other = new Map<string, MemberTicketRef[]>();
  const unmapped: MemberTicketRef[] = [];
  for (const wp of workPackages) {
    const group = getStatusGroup(wp.statusLabel ?? wp.status, statuses);
    if (!isMappedStatus(wp, statuses)) { unmapped.push(toMemberTicketRef(wp, statuses)); continue; }
    if (!INCLUDED_GROUPS.has(group)) continue;
    const type = wp.type.trim().toLowerCase();
    const ticket = toMemberTicketRef(wp, statuses);
    if (type === "task" || type === "bug" || type === "user story") {
      const typeKey = type === "user story" ? "User Story" : type[0].toUpperCase() + type.slice(1);
      byType.set(typeKey, [...(byType.get(typeKey) ?? []), ticket]);
      const assignee = wp.assignee?.trim() || "Unassigned";
      byAssignee.set(assignee, [...(byAssignee.get(assignee) ?? []), ticket]);
    } else {
      other.set(wp.type.trim() || "Unknown", [...(other.get(wp.type.trim() || "Unknown") ?? []), ticket]);
    }
  }
  const segments = (map: Map<string, MemberTicketRef[]>): WorkloadCount[] => [...map.entries()].map(([key, tickets]) => ({ key, count: tickets.length, tickets })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const otherTickets = [...other.values()].flat();
  return { total: [...byType.values()].reduce((sum, tickets) => sum + tickets.length, 0), byType: segments(byType), byAssignee: segments(byAssignee), otherTypes: { key: "Other types", count: otherTickets.length, tickets: otherTickets }, unmappedStatuses: { key: "Unmapped statuses", count: unmapped.length, tickets: unmapped } };
}

function deadlineBucket(deadline: string | null, asOf: string): PriorityLoadRow["deadlineBucket"] {
  if (!deadline) return "noDeadline";
  const value = localDateStart(deadline)?.getTime();
  const day = localDateStart(formatLocalDate(new Date(asOf)))?.getTime();
  if (value === undefined || day === undefined) return "noDeadline";
  const days = Math.round((value - day) / (24 * 60 * 60 * 1000));
  if (days < 0) return "overdue";
  if (days <= 7) return "dueWithinSevenDays";
  return "later";
}

export function computePriorityLoad(workPackages: WorkPackage[], statuses: OpenProjectStatus[] | null | undefined, asOf: string): PriorityLoadRow[] {
  const rows = new Map<string, PriorityLoadRow>();
  for (const wp of workPackages) {
    const group = getStatusGroup(wp.statusLabel ?? wp.status, statuses);
    if (!INCLUDED_GROUPS.has(group) || !isMappedStatus(wp, statuses)) continue;
    const normalizedType = wp.type.trim().toLowerCase();
    if (normalizedType !== "task" && normalizedType !== "bug" && normalizedType !== "user story") continue;
    const priority = wp.priorityLabel?.trim() || wp.priority?.trim() || "No priority";
    const type = wp.type.trim() || "Unknown";
    const bucket = deadlineBucket(effectiveDeadline(wp), asOf);
    const key = `${priority}\0${type}\0${bucket}`;
    const existing = rows.get(key) ?? { priority, type, deadlineBucket: bucket, count: 0, tickets: [] };
    existing.count += 1;
    existing.tickets.push(toMemberTicketRef(wp, statuses));
    rows.set(key, existing);
  }
  return [...rows.values()].sort((a, b) => b.count - a.count || a.priority.localeCompare(b.priority) || a.type.localeCompare(b.type) || a.deadlineBucket.localeCompare(b.deadlineBucket));
}

export function computeWorkloadExtensions(workPackages: WorkPackage[], statuses: OpenProjectStatus[] | null | undefined, flow: FlowReport): ExtendedWorkloadReport {
  const aging = new Map<string, WorkloadAgingMember>();
  for (const row of flow.aging) {
    const item = aging.get(row.assignee) ?? { key: row.assignee, underSeven: 0, sevenToFourteen: 0, fourteenOrMore: 0, overdueCount: 0, agingTickets: [], overdueTickets: [] };
    const days = row.stageAgeDays;
    if (days === null || days < 7) item.underSeven += 1;
    else if (days < 14) item.sevenToFourteen += 1;
    else item.fourteenOrMore += 1;
    item.agingTickets.push(row);
    aging.set(row.assignee, item);
  }
  const asOfDate = new Date(flow.asOf);
  for (const wp of workPackages) {
    const group = getStatusGroup(wp.statusLabel ?? wp.status, statuses);
    if (!canBeOverdue(group) || getDeadlineUrgency(effectiveDeadline(wp), false, 0, asOfDate) !== "overdue") continue;
    const key = wp.assignee?.trim() || "Unassigned";
    const item = aging.get(key) ?? { key, underSeven: 0, sevenToFourteen: 0, fourteenOrMore: 0, overdueCount: 0, agingTickets: [], overdueTickets: [] };
    item.overdueCount += 1;
    item.overdueTickets.push(toMemberTicketRef(wp, statuses));
    aging.set(key, item);
  }
  const estimateData = computeEstimateData(workPackages, statuses);
  return { ...computeAllTypeRemaining(workPackages, statuses), agingByMember: [...aging.values()].sort((a, b) => b.fourteenOrMore + b.sevenToFourteen + b.underSeven - (a.fourteenOrMore + a.sevenToFourteen + a.underSeven) || a.key.localeCompare(b.key)), priorityLoad: computePriorityLoad(workPackages, statuses, flow.asOf), asOf: flow.asOf, unassigned: computeUnassigned(workPackages, statuses), estimateCoverage: estimateData.coverage, remainingEffort: estimateData.remaining };
}
