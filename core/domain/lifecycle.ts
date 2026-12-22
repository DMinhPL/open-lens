import { resolveCompletionDate } from "@/core/domain/completion";
import { getCfdStage, type CfdStage } from "@/core/domain/cfd-stages";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { DateRange, StageTransition, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { effectiveDeadline, localDateStart } from "@/core/domain/local-time";

/** How the deadline at an instant was established: from deadline-change events, the current value only, or uncertain events. */
export type DeadlineEvidence = "history" | "current-only" | "uncertain";

/**
 * The effective deadline (Release Dev Date, else due date) in force at `instant`, reconstructed from
 * normalized deadline events. Before a field's first observed change its `before` value applies; when that
 * first change lies after the instant and has no `before` ("set to X"), the field was empty at the instant,
 * so the current work-package value is never used in its place. Only a field with no events at all falls
 * back to its current value (evidence "current-only").
 */
export function effectiveDeadlineAt(wp: WorkPackage, events: readonly NormalizedEvent[], instant: Date): { value: string | null; evidence: DeadlineEvidence } {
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
  for (const field of ["releaseDev", "dueDate"] as const) {
    const value = field === "releaseDev" ? releaseDev : dueDate;
    if (value === undefined) {
      const first = deadlineEvents.find((event) => event.deadlineField === field);
      if (first) {
        const firstTime = new Date(first.occurredAt).getTime();
        hasHistory = true;
        const prior = firstTime > instant.getTime() ? (first.before ?? null) : null;
        if (field === "releaseDev") releaseDev = prior;
        else dueDate = prior;
      }
    }
  }
  const value = effectiveDeadline({ customField25: releaseDev === undefined ? wp.customField25 : releaseDev, dueDate: dueDate === undefined ? wp.dueDate : dueDate });
  return { value, evidence: uncertain ? "uncertain" : hasHistory ? "history" : "current-only" };
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface LifecycleDuration {
  days: number | null;
  reason?: "start-not-observed" | "completion-not-observed";
}

function durationDays(start: string, end: string): number {
  return Math.round(((new Date(end).getTime() - new Date(start).getTime()) / MS_PER_DAY) * 10) / 10;
}

function completionAt(wp: WorkPackage, history: StatusHistoryById): string | null {
  const completion = resolveCompletionDate(wp, history);
  return completion.source === "history" ? completion.at : null;
}

/** Created-to-completion duration. This is lead time, even where older UI labels call it cycle time. */
export function leadTimeDays(wp: WorkPackage, history: StatusHistoryById = new Map()): LifecycleDuration {
  const completedAt = completionAt(wp, history);
  return completedAt ? { days: durationDays(wp.createdAt, completedAt) } : { days: null, reason: "completion-not-observed" };
}

/** First observed In Progress event to observed completion; missing evidence never becomes zero. */
export function cycleTimeDays(
  wp: WorkPackage,
  history: StatusHistoryById = new Map(),
  events: ReadonlyMap<number, readonly NormalizedEvent[]> | readonly NormalizedEvent[] = [],
): LifecycleDuration {
  const ticketEvents = Array.isArray(events)
    ? events.filter((event) => event.wpId === wp.id)
    : [...(events as ReadonlyMap<number, readonly NormalizedEvent[]>).get(wp.id) ?? []];
  const started = ticketEvents
    .filter((event) => event.kind === "status" && event.after?.trim().toLowerCase() === "in progress")
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))[0];
  if (!started) return { days: null, reason: "start-not-observed" };
  const completedAt = completionAt(wp, history);
  if (!completedAt) return { days: null, reason: "completion-not-observed" };
  return { days: durationDays(started.occurredAt, completedAt) };
}

/** Total observed time spent in a stage across all visits, clipped at asOf. */
export function stageResidence(transitions: readonly StageTransition[], stage: CfdStage, asOf: string, range?: DateRange): number {
  const asOfMs = new Date(asOf).getTime();
  const rangeStart = range ? localDateStart(range.from)!.getTime() : Number.NEGATIVE_INFINITY;
  const rangeEnd = Math.min(asOfMs, range ? localDateStart(range.to)!.getTime() : Number.POSITIVE_INFINITY);
  const ordered = [...transitions].sort((a, b) => a.at.localeCompare(b.at));
  let total = 0;
  for (let index = 0; index < ordered.length; index++) {
    if (ordered[index].stage !== stage) continue;
    const start = new Date(ordered[index].at).getTime();
    const next = ordered[index + 1] ? new Date(ordered[index + 1].at).getTime() : asOfMs;
    if (start < rangeEnd) total += Math.max(0, Math.min(next, rangeEnd) - Math.max(start, rangeStart));
  }
  return Math.round((total / MS_PER_DAY) * 10) / 10;
}

/** Time since the last CFD stage change; comments and unrelated field updates do not reset it. */
export function stageAge(transitions: readonly StageTransition[], asOf: string): number | null {
  if (!transitions.length) return null;
  const last = [...transitions].sort((a, b) => a.at.localeCompare(b.at)).at(-1)!;
  return Math.max(0, Math.round((new Date(asOf).getTime() - new Date(last.at).getTime()) / MS_PER_DAY * 10) / 10);
}

/** Assignee evidenced by normalized assignee events at a historical instant. */
export function ownerAt(events: readonly NormalizedEvent[], wpId: number, at: string): string {
  const cutoff = new Date(at).getTime();
  const assigneeEvents = events
    .filter((event) => event.wpId === wpId && event.kind === "assignee" && new Date(event.occurredAt).getTime() <= cutoff)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  return assigneeEvents.at(-1)?.after?.trim() || "unknown";
}

/** Converts status transitions to stage transitions without maintaining a second stage list. */
export function stageTransitions(events: readonly NormalizedEvent[], wpId: number): StageTransition[] {
  return events
    .filter((event) => event.wpId === wpId && event.kind === "status" && event.after)
    .map((event) => ({ at: event.occurredAt, stage: getCfdStage(event.after!) }))
    .filter((event): event is StageTransition => event.stage !== null && event.stage !== undefined);
}
