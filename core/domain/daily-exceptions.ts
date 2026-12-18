import { getStatusGroup, canBeOverdue } from "@/core/domain/status-groups";
import { isCompletedStatus } from "@/core/domain/completion";
import { localDateStart, addLocalDays, effectiveDeadline } from "@/core/domain/local-time";
import { stageAge, stageTransitions } from "@/core/domain/lifecycle";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { OpenProjectStatus, StatusHistoryById, WorkPackage } from "@/core/domain/types";

export const NO_MOVEMENT_THRESHOLD_DAYS = 3;

export interface NewlyOverdueException {
  workPackage: WorkPackage;
  deadline: string | null;
  deadlineEvidence: "history" | "current-only" | "uncertain";
  statusAtPreviousStart: string;
  statusAtStart: string;
}

export interface NoStatusMovementException {
  workPackage: WorkPackage;
  stage: string;
  daysInStage: number;
}

function eventsFor(events: ReadonlyMap<number, readonly NormalizedEvent[]> | readonly NormalizedEvent[], id: number): readonly NormalizedEvent[] {
  return "get" in events ? events.get(id) ?? [] : events.filter((event) => event.wpId === id);
}

function statusAtInstant(history: readonly { at: string; status: string }[], instant: Date): string | undefined {
  let status: string | undefined;
  for (const transition of [...history].sort((a, b) => a.at.localeCompare(b.at))) {
    if (new Date(transition.at).getTime() > instant.getTime()) break;
    status = transition.status;
  }
  return status;
}

function deadlineAt(wp: WorkPackage, events: readonly NormalizedEvent[], instant: Date): { value: string | null; evidence: "history" | "current-only" | "uncertain" } {
  const deadlineEvents = events.filter((event) => event.kind === "deadline").sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  let releaseDev: string | null | undefined;
  let dueDate: string | null | undefined;
  let hasHistory = false;
  let uncertain = false;
  for (const event of deadlineEvents) {
    const eventTime = new Date(event.occurredAt).getTime();
    if (event.deadlineUncertain && eventTime <= instant.getTime()) uncertain = true;
    if (eventTime <= instant.getTime() && event.deadlineField) {
      hasHistory = true;
      if (event.deadlineField === "releaseDev") releaseDev = event.after;
      else dueDate = event.after;
    }
  }
  // Before a field's first observed change, use its before value when present. If the
  // first event is still in the future and has no before value ("set to X"), the
  // field was empty at the instant; do not fall back to the current work package.
  for (const field of ["releaseDev", "dueDate"] as const) {
    const value = field === "releaseDev" ? releaseDev : dueDate;
    if (value === undefined) {
      const first = deadlineEvents.find((event) => event.deadlineField === field);
      if (first) {
        const firstTime = new Date(first.occurredAt).getTime();
        hasHistory = true;
        const prior = firstTime > instant.getTime() ? null : first.before;
        if (field === "releaseDev") releaseDev = prior;
        else dueDate = prior;
      }
    }
  }
  const value = effectiveDeadline({ customField25: releaseDev === undefined ? wp.customField25 : releaseDev, dueDate: dueDate === undefined ? wp.dueDate : dueDate });
  return { value, evidence: uncertain ? "uncertain" : hasHistory ? "history" : "current-only" };
}

function overdueAt(deadline: string | null, status: string | undefined, statuses: OpenProjectStatus[] | null | undefined, instant: Date): boolean {
  if (!deadline || !status || !canBeOverdue(getStatusGroup(status, statuses))) return false;
  const deadlineStart = localDateStart(deadline);
  return Boolean(deadlineStart && deadlineStart < instant);
}

export function newlyOverdue(
  workPackages: readonly WorkPackage[],
  statuses: OpenProjectStatus[] | null | undefined,
  selectedDate: string,
  normalizedByTicket: ReadonlyMap<number, readonly NormalizedEvent[]> | readonly NormalizedEvent[] = [],
  history: StatusHistoryById = new Map(),
): { items: NewlyOverdueException[]; notCovered: number } {
  const start = localDateStart(selectedDate);
  if (!start) throw new Error("selectedDate must be yyyy-MM-dd");
  const previous = addLocalDays(start, -1);
  const items: NewlyOverdueException[] = [];
  let notCovered = 0;
  for (const wp of workPackages) {
    if (!["task", "bug"].includes(wp.type.trim().toLowerCase())) continue;
    const transitions = history.get(wp.id);
    if (!transitions?.length) { notCovered++; continue; }
    const events = eventsFor(normalizedByTicket, wp.id);
    const beforeStatus = statusAtInstant(transitions, previous);
    const atStatus = statusAtInstant(transitions, start);
    const beforeDeadline = deadlineAt(wp, events, previous);
    const atDeadline = deadlineAt(wp, events, start);
    if (!overdueAt(beforeDeadline.value, beforeStatus, statuses, previous) && overdueAt(atDeadline.value, atStatus, statuses, start)) {
      items.push({ workPackage: wp, deadline: atDeadline.value, deadlineEvidence: atDeadline.evidence, statusAtPreviousStart: beforeStatus ?? "unknown", statusAtStart: atStatus ?? "unknown" });
    }
  }
  return { items, notCovered };
}

export function noStatusMovement(
  workPackages: readonly WorkPackage[],
  statuses: OpenProjectStatus[] | null | undefined,
  selectedDate: string,
  normalizedByTicket: ReadonlyMap<number, readonly NormalizedEvent[]> | readonly NormalizedEvent[] = [],
  thresholdDays = NO_MOVEMENT_THRESHOLD_DAYS,
): { items: NoStatusMovementException[]; notCovered: number } {
  const start = localDateStart(selectedDate);
  if (!start) throw new Error("selectedDate must be yyyy-MM-dd");
  const end = addLocalDays(start, 1);
  const items: NoStatusMovementException[] = [];
  let notCovered = 0;
  for (const wp of workPackages) {
    if (!["task", "bug"].includes(wp.type.trim().toLowerCase())) continue;
    const events = eventsFor(normalizedByTicket, wp.id);
    const statusEvents = events.filter((event) => event.kind === "status");
    if (!statusEvents.length) { notCovered++; continue; }
    const status = [...statusEvents].filter((event) => new Date(event.occurredAt).getTime() <= end.getTime()).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).at(-1)?.after ?? undefined;
    const started = statusEvents.some((event) => event.after?.trim().toLowerCase() === "in progress" && new Date(event.occurredAt) <= end);
    if (!started || !status || isCompletedStatus(status) || getStatusGroup(status, statuses) === "cancelled") continue;
    const transitions = stageTransitions(events, wp.id).filter((transition) => new Date(transition.at) <= end);
    const age = stageAge(transitions, end.toISOString());
    const lastChange = transitions.at(-1);
    const exactAge = lastChange ? Math.max(0, (end.getTime() - new Date(lastChange.at).getTime()) / (24 * 60 * 60 * 1000)) : null;
    if (age !== null && exactAge !== null && exactAge >= thresholdDays) items.push({ workPackage: wp, stage: lastChange!.stage, daysInStage: age });
  }
  return { items, notCovered };
}
