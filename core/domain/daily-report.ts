import { effectiveDeadline, localDateStart, addLocalDays, formatLocalDate } from "@/core/domain/local-time";
import { canBeOverdue, getStatusGroup } from "@/core/domain/status-groups";
import { isOpenDevelopmentWork } from "@/core/domain/workload";
import type { DailyReport, DailyReportKpi, DailyReportTicket, DailySevenDay, OpenProjectProjectMember, OpenProjectStatus, WorkPackage } from "@/core/domain/types";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { StatusHistoryById } from "@/core/domain/types";
import { extractDailyEvents, extractDailyTimeline, type DailyEvent } from "@/core/domain/daily-events";
import { newlyOverdue, noStatusMovement } from "@/core/domain/daily-exceptions";

function ticket(wp: WorkPackage, actor?: DailyEvent, extra: Partial<DailyReportTicket> = {}): DailyReportTicket {
  return { id: wp.id, subject: wp.subject, type: wp.type, status: wp.statusLabel ?? wp.status, assignee: wp.assignee, deadline: effectiveDeadline(wp), actor: actor?.actor, ...extra };
}
function inDay(value: string | undefined, start: Date, end: Date): boolean {
  if (!value) return false;
  const instant = new Date(value).getTime();
  return Number.isFinite(instant) && instant >= start.getTime() && instant < end.getTime();
}
function distinct(items: WorkPackage[]): WorkPackage[] {
  return Array.from(new Map(items.map((item) => [item.id, item])).values());
}
function kpi(label: string, items: WorkPackage[], population: string, asOf: string): DailyReportKpi {
  return { label, value: items.length, population, asOf, tickets: items.map((item) => ticket(item)) };
}
function eventKpi(label: string, events: DailyEvent[], scoped: WorkPackage[], notCovered: number[], population: string, asOf: string): DailyReportKpi {
  const byId = new Map(scoped.map((wp) => [wp.id, wp]));
  const grouped = new Map<number, DailyEvent>();
  for (const event of events) if (!grouped.has(event.ticketId)) grouped.set(event.ticketId, event);
  return { label, value: grouped.size, eventCount: events.length, notCovered: notCovered.length, population: `${population}; ${notCovered.length} not covered`, asOf, tickets: [...grouped].map(([id, event]) => ticket(byId.get(id)!, event)) };
}

export function computeDailyReport(
  workPackages: WorkPackage[],
  _members: OpenProjectProjectMember[],
  statuses: OpenProjectStatus[] | null | undefined,
  selectedDate: string,
  assignee?: string | null,
  now = new Date(),
  normalizedByTicket: ReadonlyMap<number, readonly NormalizedEvent[]> = new Map(),
  history: StatusHistoryById = new Map(),
): DailyReport {
  const start = localDateStart(selectedDate);
  if (!start) throw new Error("selectedDate must be yyyy-MM-dd");
  const nextStart = addLocalDays(start, 1);
  const nextDate = formatLocalDate(nextStart);
  const scoped = distinct(workPackages).filter((wp) => !assignee || wp.assignee === assignee);
  const development = scoped.filter((wp) => ["task", "bug"].includes(wp.type.trim().toLowerCase()) && isOpenDevelopmentWork(wp, statuses));
  const mapped = scoped.filter((wp) => { const group = getStatusGroup(wp.statusLabel ?? wp.status, statuses); return ["open", "pending", "inProgress", "review"].includes(group); });
  const due = (date: string) => development.filter((wp) => effectiveDeadline(wp) === date);
  const overdue = development.filter((wp) => {
    const deadline = effectiveDeadline(wp);
    return canBeOverdue(getStatusGroup(wp.statusLabel ?? wp.status, statuses)) && Boolean(deadline && deadline < selectedDate);
  });
  const asOf = `${selectedDate} end (Asia/Ho_Chi_Minh)`;
  const today = formatLocalDate(start);
  const tomorrow = formatLocalDate(nextStart);
  const created = scoped.filter((wp) => inDay(wp.createdAt, start, nextStart));
  const dueToday = due(today), dueTomorrow = due(tomorrow);
  const eventScoped = scoped.filter((wp) => ["task", "bug"].includes(wp.type.trim().toLowerCase()));
  const dailyEvents = extractDailyEvents(eventScoped, normalizedByTicket, { from: selectedDate, to: nextDate }, history);
  const timeline = extractDailyTimeline(eventScoped, normalizedByTicket, { from: selectedDate, to: nextDate });
  const sevenDay: DailySevenDay[] = Array.from({ length: 7 }, (_, index) => {
    const day = formatLocalDate(addLocalDays(start, index - 6));
    const dayNext = formatLocalDate(addLocalDays(localDateStart(day)!, 1));
    const events = extractDailyEvents(eventScoped, normalizedByTicket, { from: day, to: dayNext }, history).events;
    const overdue = newlyOverdue(eventScoped, statuses, day, normalizedByTicket, history);
    const movement = noStatusMovement(eventScoped, statuses, day, normalizedByTicket);
    return { date: day, startedToday: new Set(events.filter((event) => event.kind === "started").map((event) => event.ticketId)).size, devHandoffsToday: new Set(events.filter((event) => event.kind === "devHandoff").map((event) => event.ticketId)).size, returnedToday: new Set(events.filter((event) => event.kind === "returned").map((event) => event.ticketId)).size, reopenedToday: new Set(events.filter((event) => event.kind === "reopened").map((event) => event.ticketId)).size, newlyOverdue: overdue.items.length, noStatusMovement: movement.items.length };
  });
  const overdueExceptions = newlyOverdue(eventScoped, statuses, selectedDate, normalizedByTicket, history);
  const movementExceptions = noStatusMovement(eventScoped, statuses, selectedDate, normalizedByTicket);
  const notCoveredBreakdown = eventScoped.filter((wp) => !(normalizedByTicket.get(wp.id) ?? []).some((event) => event.kind === "status")).reduce((counts, wp) => { const key = `${wp.type}|${wp.statusLabel ?? wp.status}|empty-or-unparsed-history`; counts[key] = (counts[key] ?? 0) + 1; return counts; }, {} as Record<string, number>);
  const eventKpiFor = (kind: "started" | "devHandoff" | "returned" | "reopened") => eventKpi(kind === "devHandoff" ? "Dev handoffs today" : `${kind[0].toUpperCase()}${kind.slice(1)} today`, dailyEvents.events.filter((event) => event.kind === kind), eventScoped, dailyEvents.notCovered, "Task/Bug only; current assignee filter applies", `${selectedDate} local day`);
  return {
    selectedDate, nextDate,
    isHistoricalSnapshot: today !== selectedDate,
    kpis: {
      createdToday: kpi("Created today", created, "All types; date-exact", `${selectedDate} local day`),
      remainingDevelopment: kpi("Remaining development", development, "Task/Bug only; current status", asOf),
      remainingMappedWork: kpi("Remaining mapped work", mapped, "All types; current status", asOf),
      dueToday: kpi("Due today", dueToday, "Task/Bug only; unfinished development", `${selectedDate} local date`),
      dueTomorrow: kpi("Due tomorrow", dueTomorrow, "Task/Bug only; unfinished development", `${tomorrow} local date`),
      developmentOverdue: kpi("Development overdue", overdue, "Task/Bug only; unfinished development", asOf),
      acceptedToday: { label: "Accepted today", value: null, unavailableReason: "Final acceptance is not available in v1.", population: "All types", asOf: `${selectedDate} local day`, tickets: [] },
      startedToday: eventKpiFor("started"),
      devHandoffsToday: eventKpiFor("devHandoff"),
      returnedToday: eventKpiFor("returned"),
      reopenedToday: eventKpiFor("reopened"),
    },
    exceptions: { dueToday: dueToday.map((item) => ticket(item)), dueTomorrow: dueTomorrow.map((item) => ticket(item)), overdue: overdue.map((item) => ticket(item)), newlyOverdue: overdueExceptions.items.map((item) => ticket(item.workPackage, undefined, { deadline: item.deadline, deadlineEvidence: item.deadlineEvidence, statusAtPreviousStart: item.statusAtPreviousStart, statusAtStart: item.statusAtStart })), noStatusMovement: movementExceptions.items.map((item) => ticket(item.workPackage, undefined, { stage: item.stage, daysInStage: item.daysInStage })), newlyOverdueNotCovered: overdueExceptions.notCovered, noStatusMovementNotCovered: movementExceptions.notCovered },
    timeline,
    sevenDay,
    members: _members,
    notCoveredBreakdown,
    generatedAt: now.toISOString(),
  };
}
