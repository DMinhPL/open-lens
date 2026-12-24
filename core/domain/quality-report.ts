import { CFD_EXCLUDED_STATUS_SET, cfdStageRank, getCfdStage } from "@/core/domain/cfd-stages";
import { computeFlowReport, isFlowWorkPackage } from "@/core/domain/flow-report";
import { isCompletedStatus, resolveCompletionDate } from "@/core/domain/completion";
import { cycleTimeDays, leadTimeDays, ownerAt } from "@/core/domain/lifecycle";
import { isWithinDateRange } from "@/core/domain/date-range";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { DateRange, FlowHistoryCoverage, MemberTicketRef, QualityDecisionSummary, QualityReport, QualityReworkReport, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { DEV_WORK_TYPE_KEYS, DEV_WORK_TYPES, isDevWorkType, toDevWorkType, type DevWorkType } from "@/core/domain/work-types";

const REOPEN_WINDOW_DAYS = 14;
const IMMATURE_QC_DAYS = 7;

function ticket(workPackage: WorkPackage): MemberTicketRef {
  return {
    id: workPackage.id,
    subject: workPackage.subject,
    type: workPackage.type,
    status: workPackage.statusLabel ?? workPackage.status,
    deadline: workPackage.derivedDueDate ?? workPackage.dueDate ?? null,
    typeColumn: DEV_WORK_TYPE_KEYS[toDevWorkType(workPackage.type) ?? "Bug"],
    statusColumn: "active",
    overdue: false,
  };
}

function isUnfinishedBug(workPackage: WorkPackage): boolean {
  const status = (workPackage.statusLabel ?? workPackage.status).trim().toLowerCase();
  return workPackage.type === "Bug" && !isCompletedStatus(workPackage.statusLabel) && !CFD_EXCLUDED_STATUS_SET.has(status);
}

function statusEvents(workPackage: WorkPackage, normalizedByTicket: ReadonlyMap<number, readonly NormalizedEvent[]>): NormalizedEvent[] {
  return [...(normalizedByTicket.get(workPackage.id) ?? [])]
    .filter((event) => event.kind === "status")
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}

function isCompletedTransition(event: NormalizedEvent): boolean {
  return isCompletedStatus(event.after ?? "") && !isCompletedStatus(event.before ?? "");
}

function firstQcDecision(workPackage: WorkPackage, events: NormalizedEvent[], range: DateRange) {
  const firstQc = events.find((event) => getCfdStage(event.after ?? "") === "qc");
  if (!firstQc || !isWithinDateRange(firstQc.occurredAt, range)) return { kind: "outside" as const };
  const asOf = new Date(`${range.to}T23:59:59.999Z`).getTime();
  const immature = asOf - new Date(firstQc.occurredAt).getTime() < IMMATURE_QC_DAYS * 24 * 60 * 60 * 1000;
  let seenQc = false;
  for (const event of events) {
    if (new Date(event.occurredAt).getTime() < new Date(firstQc.occurredAt).getTime()) continue;
    const from = getCfdStage(event.before ?? "");
    const to = getCfdStage(event.after ?? "");
    if (to === "qc") { seenQc = true; continue; }
    if (!seenQc || !from || !to || from === "unknown" || to === "unknown") continue;
    if (to === "done") return { kind: "pass" as const };
    if (from !== "done" && cfdStageRank[to] < cfdStageRank[from]) return { kind: "return" as const };
  }
  return { kind: immature ? "immature" as const : "no-decision" as const, status: workPackage.statusLabel ?? workPackage.status };
}

export function computeQualityReport(
  workPackages: WorkPackage[],
  range: DateRange,
  history: StatusHistoryById,
  historyCoverage?: FlowHistoryCoverage,
  normalizedByTicket: ReadonlyMap<number, readonly NormalizedEvent[]> = new Map(),
): QualityReport {
  // The flow report owns local-week boundaries, distinct inflow semantics, and status mapping.
  const flow = computeFlowReport(workPackages, range, history, historyCoverage);
  const bugInflow = flow.weekly.map((bucket) => {
    const tickets = bucket.tickets.inflow.filter((item) => item.type === "Bug");
    return { label: bucket.label, date: bucket.date, partial: bucket.partial, count: tickets.length, tickets };
  });
  const byPriority = new Map<string, MemberTicketRef[]>();
  for (const workPackage of workPackages.filter(isUnfinishedBug)) {
    const priority = workPackage.priorityLabel !== undefined ? workPackage.priorityLabel.trim() || "No priority" : workPackage.priority?.trim() || "No priority";
    const tickets = byPriority.get(priority) ?? [];
    tickets.push(ticket(workPackage));
    byPriority.set(priority, tickets);
  }
  const bugBacklog = [...byPriority.entries()]
    .map(([key, tickets]) => ({ key, count: tickets.length, tickets }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const percentile = (values: number[], p: number) => values.length ? [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil(values.length * p) - 1)] : null;
  const bugs = workPackages.filter((wp) => wp.type === "Bug");
  const resolved = bugs.map((wp) => ({ wp, completion: resolveCompletionDate(wp, history) })).filter(({ completion }) => completion.source === "history" && isWithinDateRange(completion.at, range));
  const resolvedByWeek = flow.weekly.map((bucket) => {
    const tickets = resolved.filter(({ completion }) => {
      const d = new Date(completion.at).getTime(); const start = new Date(bucket.date).getTime();
      return d >= start && d < start + 7 * 24 * 60 * 60 * 1000;
    }).map(({ wp, completion }) => ({ ...ticket(wp), eventAt: completion.at }));
    return { label: bucket.label, date: bucket.date, partial: bucket.partial, count: tickets.length, tickets };
  });
  const lead = resolved.map(({ wp }) => leadTimeDays(wp, history).days).filter((days): days is number => days !== null);
  const cycle = resolved.map(({ wp }) => cycleTimeDays(wp, history, normalizedByTicket).days);
  const cycleValues = cycle.filter((days): days is number => days !== null);
  const reworkEvents = new Map<number, QualityReworkReport["items"][number]["returnEvents"]>();
  for (const wp of workPackages.filter((candidate) => isDevWorkType(candidate.type))) {
    const events = [...(normalizedByTicket.get(wp.id) ?? [])].filter((event) => event.kind === "status").sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const firstQcAt = events.find((event) => getCfdStage(event.after ?? "") === "qc")?.occurredAt;
    const hadQc = firstQcAt !== undefined && isWithinDateRange(firstQcAt, range);
    if (!hadQc) continue;
    const itemEvents = events.flatMap((event, index) => {
      if (!isWithinDateRange(event.occurredAt, range)) return [];
      if (firstQcAt === undefined || new Date(event.occurredAt).getTime() < new Date(firstQcAt).getTime()) return [];
      const from = getCfdStage(event.before ?? events[index - 1]?.after ?? ""); const to = getCfdStage(event.after ?? "");
      if (!from || !to || from === "done" || to === "done" || from === "unknown" || to === "unknown" || cfdStageRank[to] >= cfdStageRank[from] || (from === "inProgress" && to === "qc")) return [];
      const observedOwner = ownerAt(events, wp.id, event.occurredAt);
      return [{ ticketId: wp.id, from: event.before ?? from, to: event.after ?? to, at: event.occurredAt, actor: event.actor, owner: observedOwner === "unknown" ? wp.assignee || "Unassigned" : observedOwner }];
    });
    if (itemEvents.length) reworkEvents.set(wp.id, itemEvents);
  }
  const reworkItems = workPackages.filter((wp) => reworkEvents.has(wp.id)).map((wp) => ({ ...ticket(wp), returnEvents: reworkEvents.get(wp.id)! }));
  const cohortCount = workPackages.filter((wp) => (isDevWorkType(wp.type)) && [...(normalizedByTicket.get(wp.id) ?? [])].some((event) => event.kind === "status" && getCfdStage(event.after ?? "") === "qc" && isWithinDateRange(event.occurredAt, range))).length;
  const diagnostics: string[] = [];
  const decisionFor = (type: DevWorkType | "Total"): QualityDecisionSummary => {
    const candidates = workPackages.filter((wp) => (type === "Total" ? isDevWorkType(wp.type) : toDevWorkType(wp.type) === type));
    const passTickets: MemberTicketRef[] = [], returnTickets: MemberTicketRef[] = [], noDecisionTickets: MemberTicketRef[] = [], immatureTickets: MemberTicketRef[] = [];
    for (const wp of candidates) {
      const result = firstQcDecision(wp, statusEvents(wp, normalizedByTicket), range);
      if (result.kind === "pass") passTickets.push(ticket(wp));
      else if (result.kind === "return") returnTickets.push(ticket(wp));
      else if (result.kind === "immature") immatureTickets.push(ticket(wp));
      else if (result.kind === "no-decision") noDecisionTickets.push(ticket(wp));
      if (result.kind === "no-decision" && result.status && !getCfdStage(result.status)) diagnostics.push(`${wp.type} #${wp.id}: unrecognized or undecided QC status '${result.status}'`);
    }
    const decidedCount = passTickets.length + returnTickets.length;
    return { type, passCount: passTickets.length, returnCount: returnTickets.length, decidedCount, passRatePercent: decidedCount ? passTickets.length / decidedCount * 100 : null, returnRatePercent: decidedCount ? returnTickets.length / decidedCount * 100 : null, noDecisionCount: noDecisionTickets.length, immatureCount: immatureTickets.length, passTickets, returnTickets, noDecisionTickets, immatureTickets };
  };
  const firstPass = { byType: [...DEV_WORK_TYPES.map(decisionFor), decisionFor("Total")], diagnostics };
  const reopenCandidates = workPackages.filter((wp) => isDevWorkType(wp.type));
  const completedTickets: MemberTicketRef[] = [], reopenedTickets: MemberTicketRef[] = [], immatureTickets: MemberTicketRef[] = [];
  const asOf = new Date(`${range.to}T23:59:59.999Z`).getTime();
  for (const wp of reopenCandidates) {
    const events = statusEvents(wp, normalizedByTicket);
    const completion = events.find((event) => isWithinDateRange(event.occurredAt, range) && isCompletedTransition(event));
    if (!completion) continue;
    const age = asOf - new Date(completion.occurredAt).getTime();
    if (age < REOPEN_WINDOW_DAYS * 24 * 60 * 60 * 1000) { immatureTickets.push(ticket(wp)); continue; }
    completedTickets.push(ticket(wp));
    const reopened = events.some((event) => {
      const delta = new Date(event.occurredAt).getTime() - new Date(completion.occurredAt).getTime();
      return delta >= 0 && delta <= REOPEN_WINDOW_DAYS * 24 * 60 * 60 * 1000 && isCompletedStatus(event.before ?? "") && !isCompletedStatus(event.after ?? "") && getCfdStage(event.after ?? "") !== null;
    });
    if (reopened) reopenedTickets.push(ticket(wp));
  }
  const reopen = { windowDays: REOPEN_WINDOW_DAYS, matureCount: completedTickets.length, reopenedCount: reopenedTickets.length, ratePercent: completedTickets.length ? reopenedTickets.length / completedTickets.length * 100 : null, immatureCount: immatureTickets.length, completedTickets, reopenedTickets, immatureTickets };
  return { bugInflow, bugBacklog, unfinishedBugCount: bugBacklog.reduce((sum, bucket) => sum + bucket.count, 0), resolvedBugInflow: resolvedByWeek, resolvedBugCount: resolved.length, resolutionLeadTime: { p50Days: percentile(lead, .5), p85Days: percentile(lead, .85), n: lead.length, excludedStartNotObserved: 0, lowConfidence: lead.length < 5 }, cycleTime: { p50Days: percentile(cycleValues, .5), p85Days: percentile(cycleValues, .85), n: cycleValues.length, excludedStartNotObserved: cycle.length - cycleValues.length, lowConfidence: cycleValues.length < 5 }, rework: { label: "workflow returns — not proof of a defect", cohortCount, returnedItemCount: reworkItems.length, ratePercent: cohortCount ? reworkItems.length / cohortCount * 100 : 0, returnEventCount: reworkItems.reduce((sum, item) => sum + item.returnEvents.length, 0), frequencyPerReturnedItem: reworkItems.length ? reworkItems.reduce((sum, item) => sum + item.returnEvents.length, 0) / reworkItems.length : null, items: reworkItems }, firstPass, reopen, historyCoverage, generatedAt: new Date().toISOString() };
}

export function isQualityWorkPackage(workPackage: WorkPackage): boolean {
  return isFlowWorkPackage(workPackage);
}
