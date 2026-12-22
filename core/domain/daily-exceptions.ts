import { getStatusGroup, canBeOverdue } from "@/core/domain/status-groups";
import { isCompletedStatus } from "@/core/domain/completion";
import { localDateStart, addLocalDays } from "@/core/domain/local-time";
import { effectiveDeadlineAt as deadlineAt, stageAge, stageTransitions } from "@/core/domain/lifecycle";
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
