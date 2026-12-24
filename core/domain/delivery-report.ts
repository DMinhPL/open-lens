import { isWithinDateRange } from "@/core/domain/date-range";
import { addLocalDays, effectiveDeadline, localDateStart } from "@/core/domain/local-time";
import { effectiveDeadlineAt, ownerAt } from "@/core/domain/lifecycle";
import { isOverdue } from "@/core/domain/pm-stats";
import { getStatusGroup } from "@/core/domain/status-groups";
import type { DateRange, OpenProjectStatus, WorkPackage } from "@/core/domain/types";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import { devHandoffStatuses, isDevWorkType, toDevWorkType, type DevWorkType } from "@/core/domain/work-types";

export interface DeliveryItem { id: number; subject: string; type: DevWorkType; ownerAtEvent: string; completedAt: string; originalDeadline: string | null; currentDeadline: string | null; slipDays: number | null; baselineEligible: boolean; proxyEligible: boolean; onTimeBaseline: boolean | null; onTimeProxy: boolean | null; }
export interface DeliveryRate { onTime: number; n: number; tickets: DeliveryItem[]; unavailable: boolean; }
/** An unfinished Task/Bug past its development deadline, by the same rule as the Overdue tickets card. */
export interface DeliveryOverdueTicket { id: number; subject: string; type: DevWorkType; status: string; assignee: string; deadline: string; }
export interface DeliveryReport { baseline: DeliveryRate; proxy: DeliveryRate; noDeadlineExcluded: number; slippage: { slippedItems: number; medianSlipDays: number | null; tickets: DeliveryItem[] }; overdueOpen: number; overdueOpenTickets: DeliveryOverdueTicket[]; items: DeliveryItem[]; }

const day = 86400000;
/** First development completion in the range; the range is whole Asia/Ho_Chi_Minh days, like every other /pm metric. */
function completion(events: readonly NormalizedEvent[], type: string, range: DateRange): NormalizedEvent | undefined {
  return [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).find((e) => e.kind === "status" && isWithinDateRange(e.occurredAt, range) && devHandoffStatuses(type).includes(e.after?.trim().toLowerCase() ?? ""));
}
function onOrBeforeLocalDay(at: string, deadline: string): boolean {
  const start = localDateStart(deadline); return start ? new Date(at).getTime() <= addLocalDays(start, 1).getTime() - 1 : false;
}
function median(values: number[]): number | null { if (!values.length) return null; const v = [...values].sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]!; }
function rateFor(xs: DeliveryItem[], key: "onTimeBaseline" | "onTimeProxy"): DeliveryRate { return { onTime: xs.filter((x) => x[key]).length, n: xs.length, tickets: xs, unavailable: xs.length === 0 }; }

/** On-time share as a whole percentage, or null (shown as N/A) when no ticket is eligible. */
export function deliveryRatePercent(rate: Pick<DeliveryRate, "onTime" | "n">): number | null {
  return rate.n === 0 ? null : Math.round((rate.onTime / rate.n) * 100);
}

/** "34 / 112 (30%)", or N/A when no ticket is eligible; "-" while the report is still loading. */
export function formatDeliveryRate(rate: Pick<DeliveryRate, "onTime" | "n"> | undefined): string {
  if (!rate) return "-";
  const percent = deliveryRatePercent(rate);
  return percent === null ? "N/A (no eligible tickets)" : `${rate.onTime} / ${rate.n} (${percent}%)`;
}

/**
 * Development overdue for Tasks and Bugs: the Overdue tickets card's rule (`isOverdue`: Open, Pending or
 * In Progress group, effective deadline before the local today), restricted to Task/Bug. Finished, QC-stage
 * and cancelled work is never overdue.
 */
function overdueDevelopmentWork(workPackages: WorkPackage[], statuses: OpenProjectStatus[] | null | undefined): DeliveryOverdueTicket[] {
  return workPackages
    .filter((wp) => (isDevWorkType(wp.type)) && isOverdue(wp, getStatusGroup(wp.statusLabel ?? wp.status, statuses)))
    .map((wp) => ({ id: wp.id, subject: wp.subject, type: toDevWorkType(wp.type)!, status: wp.statusLabel ?? wp.status, assignee: wp.assignee?.trim() || "Unassigned", deadline: effectiveDeadline(wp)! }));
}

/** Narrows the team report to one member: completions by owner at the event, overdue work by current assignee. */
export function filterDeliveryReport(report: DeliveryReport, owner: string): DeliveryReport {
  const items = report.items.filter((item) => item.ownerAtEvent === owner);
  const baselineItems = items.filter((item) => item.baselineEligible); const proxyItems = items.filter((item) => item.proxyEligible); const slipped = items.filter((item) => item.slipDays !== null && item.slipDays > 0);
  const overdueOpenTickets = report.overdueOpenTickets.filter((ticket) => ticket.assignee === owner);
  return { baseline: rateFor(baselineItems, "onTimeBaseline"), proxy: rateFor(proxyItems, "onTimeProxy"), noDeadlineExcluded: items.filter((item) => !item.originalDeadline && !item.currentDeadline).length, slippage: { slippedItems: slipped.length, medianSlipDays: median(slipped.map((item) => item.slipDays!)), tickets: slipped }, overdueOpen: overdueOpenTickets.length, overdueOpenTickets, items };
}

export function computeDeliveryReport(workPackages: WorkPackage[], range: DateRange, normalized: ReadonlyMap<number, readonly NormalizedEvent[]>, statuses?: OpenProjectStatus[] | null): DeliveryReport {
  const items: DeliveryItem[] = []; let noDeadlineExcluded = 0;
  for (const wp of workPackages.filter((x) => isDevWorkType(x.type))) {
    const events = normalized.get(wp.id) ?? []; const done = completion(events, wp.type, range); if (!done) continue;
    const firstStarted = [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).find((e) => e.kind === "status" && e.after?.trim().toLowerCase() === "in progress");
    // Baseline = the deadline in force when work first started, reconstructed from deadline events (never today's value).
    const atStart = firstStarted ? effectiveDeadlineAt(wp, events, new Date(firstStarted.occurredAt)) : null;
    const original = atStart ? { value: atStart.value, certain: atStart.evidence !== "uncertain" } : { value: null, certain: false };
    const current = effectiveDeadlineAt(wp, events, new Date()).value; const owner = ownerAt(events, wp.id, done.occurredAt);
    const baselineEligible = Boolean(original.value && original.certain); const proxyEligible = !baselineEligible && Boolean(current);
    if (!original.value && !current) noDeadlineExcluded++;
    const slipDays = original.value && current ? Math.round((new Date(`${current}T00:00:00Z`).getTime() - new Date(`${original.value}T00:00:00Z`).getTime()) / day) : null;
    items.push({ id: wp.id, subject: wp.subject, type: toDevWorkType(wp.type)!, ownerAtEvent: owner, completedAt: done.occurredAt, originalDeadline: original.value, currentDeadline: current, slipDays, baselineEligible, proxyEligible, onTimeBaseline: baselineEligible ? onOrBeforeLocalDay(done.occurredAt, original.value!) : null, onTimeProxy: proxyEligible ? onOrBeforeLocalDay(done.occurredAt, current!) : null });
  }
  const baselineItems = items.filter((x) => x.baselineEligible); const proxyItems = items.filter((x) => x.proxyEligible);
  const slipped = items.filter((x) => x.slipDays !== null && x.slipDays > 0);
  const overdueOpenTickets = overdueDevelopmentWork(workPackages, statuses);
  return { baseline: rateFor(baselineItems, "onTimeBaseline"), proxy: rateFor(proxyItems, "onTimeProxy"), noDeadlineExcluded, slippage: { slippedItems: slipped.length, medianSlipDays: median(slipped.map((x) => x.slipDays!)), tickets: slipped }, overdueOpen: overdueOpenTickets.length, overdueOpenTickets, items };
}
