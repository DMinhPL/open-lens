import { resolveCompletionDate } from "@/core/domain/completion";
import { getCfdStage, type CfdStage } from "@/core/domain/cfd-stages";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { DateRange, StageTransition, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import { localDateStart } from "@/core/domain/local-time";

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
