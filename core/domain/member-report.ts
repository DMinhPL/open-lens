import { computeFlowReport } from "@/core/domain/flow-report";
import { ownerAt } from "@/core/domain/lifecycle";
import { isWithinDateRange } from "@/core/domain/date-range";
import type { DateRange, MemberReport, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import { computeDeliveryReport, filterDeliveryReport } from "@/core/domain/delivery-report";
import { computeQualityReport } from "@/core/domain/quality-report";
import { devHandoffStatuses, isDevWorkType, toDevWorkType } from "@/core/domain/work-types";

function actor(event: NormalizedEvent): string {
  return event.actor.state === "known" ? event.actor.name : event.actor.state === "unassigned" ? "unassigned" : "unknown";
}

/** Member detail read model. It delegates current-state metrics to the team flow rules. */
export function computeMemberReport(
  workPackages: WorkPackage[],
  member: string,
  range: DateRange,
  history: StatusHistoryById,
  normalized: ReadonlyMap<number, readonly NormalizedEvent[]> = new Map(),
  asOf?: string,
): MemberReport {
  const scoped = workPackages.filter((wp) => (wp.assignee?.trim() || "Unassigned") === member);
  const taskBugs = scoped.filter((wp) => isDevWorkType(wp.type));
  const flow = computeFlowReport(taskBugs, range, history, undefined, { asOf });
  const items = workPackages.filter((wp) => isDevWorkType(wp.type)).flatMap((wp) => (normalized.get(wp.id) ?? [])
    .filter((event) => {
      if (event.kind !== "status" || !isWithinDateRange(event.occurredAt, range)) return false;
      const status = (event.after ?? "").trim().toLowerCase();
      return devHandoffStatuses(wp.type).includes(status);
    })
    .map((event) => ({ id: wp.id, subject: wp.subject, type: toDevWorkType(wp.type)!, eventDate: event.occurredAt, ownerAtEvent: ownerAt(normalized.get(wp.id) ?? [], wp.id, event.occurredAt), actor: actor(event) }))
    .filter((item) => item.ownerAtEvent === member));
  const unique = [...new Map(items.map((item) => [item.id, item])).values()].sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const delivery = computeDeliveryReport(workPackages, range, normalized);
  const qualityReport = computeQualityReport(workPackages, range, history, undefined, normalized);
  const ownerFor = (id: number, kind: "qc" | "completion") => { const events = normalized.get(id) ?? []; const target = [...events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).find((e) => e.kind === "status" && (kind === "qc" ? e.after?.toLowerCase().includes("qc") || e.after?.toLowerCase().includes("review") : ["done", "developed", "resolved"].includes(e.after?.toLowerCase() ?? ""))); return target ? ownerAt(events, id, target.occurredAt) : "unknown"; };
  const first = qualityReport.firstPass.byType.find((x) => x.type === "Total")!;
  const passTickets = first.passTickets.filter((x) => ownerFor(x.id, "qc") === member); const returnTickets = first.returnTickets.filter((x) => ownerFor(x.id, "qc") === member);
  const reworkTickets = qualityReport.rework.items.filter((x) => ownerAt(normalized.get(x.id) ?? [], x.id, x.returnEvents[0]?.at ?? "") === member);
  const reopenTickets = qualityReport.reopen.reopenedTickets.filter((x) => ownerFor(x.id, "completion") === member);
  const weekly = new Map<string, typeof unique>();
  for (const item of unique) {
    const date = new Date(item.eventDate); const monday = new Date(date); monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const key = monday.toISOString().slice(0, 10); weekly.set(key, [...(weekly.get(key) ?? []), item]);
  }
  const memberWip = flow.byAssignee.find((row) => row.key === member)?.count ?? 0;
  return {
    member, range, flow: { ...flow, currentWip: memberWip },
    throughput: { total: unique.length, items: unique, weekly: [...weekly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => ({ label: date, date, count: rows.length, items: rows })) },
    unavailable: [], delivery: filterDeliveryReport(delivery, member),
    quality: { firstPass: { pass: passTickets.length, returned: returnTickets.length, n: passTickets.length + returnTickets.length, passTickets, returnedTickets: returnTickets }, rework: { returned: reworkTickets.length, n: qualityReport.rework.cohortCount, tickets: reworkTickets }, reopen: { reopened: reopenTickets.length, n: qualityReport.reopen.matureCount, tickets: reopenTickets }, confirmedDefect: { unavailable: true, reason: "No Bug -> originating ticket link is available." }, lowConfidence: passTickets.length + returnTickets.length < 5 },
    generatedAt: new Date().toISOString(),
  };
}
