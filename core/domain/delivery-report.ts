import { effectiveDeadline, localDateStart, addLocalDays } from "@/core/domain/local-time";
import { ownerAt } from "@/core/domain/lifecycle";
import type { DateRange, WorkPackage } from "@/core/domain/types";
import type { NormalizedEvent } from "@/core/domain/normalized-event";

export interface DeliveryItem { id: number; subject: string; type: "Task" | "Bug"; ownerAtEvent: string; completedAt: string; originalDeadline: string | null; currentDeadline: string | null; slipDays: number | null; baselineEligible: boolean; proxyEligible: boolean; onTimeBaseline: boolean | null; onTimeProxy: boolean | null; }
export interface DeliveryRate { onTime: number; n: number; tickets: DeliveryItem[]; unavailable: boolean; }
export interface DeliveryReport { baseline: DeliveryRate; proxy: DeliveryRate; noDeadlineExcluded: number; slippage: { slippedItems: number; medianSlipDays: number | null; tickets: DeliveryItem[] }; overdueOpen: number; items: DeliveryItem[]; }

const day = 86400000;
function completion(events: readonly NormalizedEvent[], type: string, range: DateRange): NormalizedEvent | undefined {
  return [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).find((e) => e.kind === "status" && new Date(e.occurredAt) >= new Date(`${range.from}T00:00:00Z`) && new Date(e.occurredAt) <= new Date(`${range.to}T23:59:59.999Z`) && (type === "Bug" ? e.after?.trim().toLowerCase() === "resolved" : ["developed", "done"].includes(e.after?.trim().toLowerCase() ?? "")));
}
function deadlineAt(wp: WorkPackage, events: readonly NormalizedEvent[], instant: Date): { value: string | null; certain: boolean } {
  let release: string | null | undefined; let due: string | null | undefined; let uncertain = false;
  for (const e of [...events].filter((x) => x.kind === "deadline").sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))) {
    if (new Date(e.occurredAt) > instant) break;
    if (e.deadlineUncertain) uncertain = true;
    if (e.deadlineField === "releaseDev") release = e.after;
    if (e.deadlineField === "dueDate") due = e.after;
  }
  return { value: effectiveDeadline({ customField25: release === undefined ? wp.customField25 : release, dueDate: due === undefined ? wp.dueDate : due }), certain: !uncertain };
}
function onOrBeforeLocalDay(at: string, deadline: string): boolean {
  const start = localDateStart(deadline); return start ? new Date(at).getTime() <= addLocalDays(start, 1).getTime() - 1 : false;
}
function median(values: number[]): number | null { if (!values.length) return null; const v = [...values].sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]!; }
function rateFor(xs: DeliveryItem[], key: "onTimeBaseline" | "onTimeProxy"): DeliveryRate { return { onTime: xs.filter((x) => x[key]).length, n: xs.length, tickets: xs, unavailable: xs.length === 0 }; }

export function filterDeliveryReport(report: DeliveryReport, owner: string): DeliveryReport {
  const items = report.items.filter((item) => item.ownerAtEvent === owner);
  const baselineItems = items.filter((item) => item.baselineEligible); const proxyItems = items.filter((item) => item.proxyEligible); const slipped = items.filter((item) => item.slipDays !== null && item.slipDays > 0);
  return { baseline: rateFor(baselineItems, "onTimeBaseline"), proxy: rateFor(proxyItems, "onTimeProxy"), noDeadlineExcluded: items.filter((item) => !item.originalDeadline && !item.currentDeadline).length, slippage: { slippedItems: slipped.length, medianSlipDays: median(slipped.map((item) => item.slipDays!)), tickets: slipped }, overdueOpen: report.overdueOpen, items };
}

export function computeDeliveryReport(workPackages: WorkPackage[], range: DateRange, normalized: ReadonlyMap<number, readonly NormalizedEvent[]>): DeliveryReport {
  const items: DeliveryItem[] = []; let noDeadlineExcluded = 0;
  for (const wp of workPackages.filter((x) => x.type === "Task" || x.type === "Bug")) {
    const events = normalized.get(wp.id) ?? []; const done = completion(events, wp.type, range); if (!done) continue;
    const firstStarted = [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).find((e) => e.kind === "status" && e.after?.trim().toLowerCase() === "in progress");
    const original = firstStarted ? deadlineAt(wp, events, new Date(firstStarted.occurredAt)) : { value: null, certain: false };
    const current = deadlineAt(wp, events, new Date()).value; const owner = ownerAt(events, wp.id, done.occurredAt);
    const baselineEligible = Boolean(original.value && original.certain); const proxyEligible = !baselineEligible && Boolean(current);
    if (!original.value && !current) noDeadlineExcluded++;
    const slipDays = original.value && current ? Math.round((new Date(`${current}T00:00:00Z`).getTime() - new Date(`${original.value}T00:00:00Z`).getTime()) / day) : null;
    items.push({ id: wp.id, subject: wp.subject, type: wp.type as "Task" | "Bug", ownerAtEvent: owner, completedAt: done.occurredAt, originalDeadline: original.value, currentDeadline: current, slipDays, baselineEligible, proxyEligible, onTimeBaseline: baselineEligible ? onOrBeforeLocalDay(done.occurredAt, original.value!) : null, onTimeProxy: proxyEligible ? onOrBeforeLocalDay(done.occurredAt, current!) : null });
  }
  const baselineItems = items.filter((x) => x.baselineEligible); const proxyItems = items.filter((x) => x.proxyEligible);
  const rate = rateFor;
  const slipped = items.filter((x) => x.slipDays !== null && x.slipDays > 0);
  const overdueOpen = workPackages.filter((x) => (x.type === "Task" || x.type === "Bug") && x.statusLabel && !["done", "developed", "resolved", "closed"].includes(x.statusLabel.toLowerCase()) && effectiveDeadline(x) && new Date(`${effectiveDeadline(x)}T23:59:59.999Z`) < new Date()).length;
  return { baseline: rate(baselineItems, "onTimeBaseline"), proxy: rate(proxyItems, "onTimeProxy"), noDeadlineExcluded, slippage: { slippedItems: slipped.length, medianSlipDays: median(slipped.map((x) => x.slipDays!)), tickets: slipped }, overdueOpen, items };
}
