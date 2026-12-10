import { CFD_STAGES, getCfdStage, type CfdStage } from "@/core/domain/cfd-stages";
import type { DateRange, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { getDateRangeBounds } from "@/core/domain/date-range";

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function daysInRange(range: DateRange): Date[] {
  const { start, end } = getDateRangeBounds(range);
  const tomorrow = addDays(new Date(), 1);
  tomorrow.setUTCHours(0, 0, 0, 0);
  const last = end < tomorrow ? end : tomorrow;
  const days: Date[] = [];
  for (let day = start; day < last; day = addDays(day, 1)) days.push(day);
  return days;
}

export function statusAt(history: readonly { at: string; status: string }[], cutoff: Date): string | undefined {
  let status: string | undefined;
  for (const transition of history) {
    if (new Date(transition.at) >= cutoff) break;
    status = transition.status;
  }
  return status;
}

export function flowStageOn(wp: WorkPackage, dayEnd: Date, history: StatusHistoryById): CfdStage | null {
  if (new Date(wp.createdAt) >= dayEnd) return null;
  const transitions = history.get(wp.id);
  if (transitions) {
    const status = statusAt(transitions, dayEnd) ?? transitions[0]?.status;
    const stage = status ? getCfdStage(status) : undefined;
    return stage === undefined ? "backlog" : stage;
  }
  const current = getCfdStage(wp.statusLabel ?? wp.status);
  if (current === null) return null;
  if (current === "done") return new Date(wp.closedAt ?? wp.updatedAt) < dayEnd ? "done" : "unknown";
  return current ?? "backlog";
}

export function computeFlowSnapshots(workPackages: WorkPackage[], range: DateRange, history: StatusHistoryById) {
  const relevant = workPackages.filter((wp) => wp.type === "Task" || wp.type === "Bug");
  return daysInRange(range).map((day) => {
    const dayEnd = addDays(day, 1);
    const counts = Object.fromEntries(CFD_STAGES.map((stage) => [stage.key, 0])) as Record<CfdStage, number>;
    for (const wp of relevant) {
      const stage = flowStageOn(wp, dayEnd, history);
      if (stage) counts[stage]++;
    }
    return { date: day, counts };
  });
}
