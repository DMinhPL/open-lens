import { devHandoffStatuses } from "@/core/domain/work-types";
import { getCfdStage, CFD_STAGES } from "@/core/domain/cfd-stages";
import { resolveCompletionDate } from "@/core/domain/completion";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { DateRange, StatusHistoryById, WorkPackage } from "@/core/domain/types";
import type { PrincipalRef } from "@/core/domain/identity";

export type DailyEventKind = "created" | "started" | "devHandoff" | "returned" | "reopened" | "completed";
export interface DailyEvent { ticketId: number; kind: DailyEventKind; at: string; from: string | null; to: string | null; actor?: PrincipalRef; }
export type DailyTimelineKind = "status" | "assignee" | "deadline";
export interface DailyTimelineEvent { ticketId: number; kind: DailyTimelineKind; at: string; from: string | null; to: string | null; actor: PrincipalRef; owner: string; activityId: number; version: number; }
export interface DailyEventResult { events: DailyEvent[]; distinctTicketCount: number; eventCount: number; notCovered: number[]; }

/** Status events leaving a completed state, retained separately from generic returned events. */
export function extractReopenedEvents(events: readonly NormalizedEvent[], range: DateRange): DailyEventResult {
  return extractTransitionEvents(events, range, (before, after) => ["done", "developed", "confirmed", "closed"].includes(before) && !["done", "developed", "confirmed", "closed", "cancelled", "rejected"].includes(after));
}

/** Status events entering a cancelled/rejected state. */
export function extractCancelledEvents(events: readonly NormalizedEvent[], range: DateRange): DailyEventResult {
  return extractTransitionEvents(events, range, (_before, after) => ["cancelled", "rejected"].includes(after));
}

function extractTransitionEvents(events: readonly NormalizedEvent[], range: DateRange, predicate: (before: string, after: string) => boolean): DailyEventResult {
  const start = new Date(`${range.from}T00:00:00+07:00`).getTime(); const end = new Date(`${range.to}T00:00:00+07:00`).getTime(); const ordered = [...events].filter((event) => event.kind === "status").sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)); const result: DailyEvent[] = [];
  for (let i = 0; i < ordered.length; i++) { const event = ordered[i]; const before = ordered[i - 1]?.after?.trim().toLowerCase() ?? ""; const after = event.after?.trim().toLowerCase() ?? ""; const at = new Date(event.occurredAt).getTime(); if (at >= start && at < end && predicate(before, after)) result.push({ ticketId: event.wpId, kind: after === "cancelled" || after === "rejected" ? "returned" : "reopened", at: event.occurredAt, from: event.before, to: event.after, actor: event.actor }); }
  return { events: result, distinctTicketCount: new Set(result.map((event) => event.ticketId)).size, eventCount: result.length, notCovered: [] };
}

export function extractDailyTimeline(workPackages: WorkPackage[], normalizedByTicket: ReadonlyMap<number, readonly NormalizedEvent[]>, range: DateRange): DailyTimelineEvent[] {
  const start = new Date(`${range.from}T00:00:00+07:00`).getTime();
  const end = new Date(`${range.to}T00:00:00+07:00`).getTime();
  const result: DailyTimelineEvent[] = [];
  for (const wp of workPackages) {
    for (const event of normalizedByTicket.get(wp.id) ?? []) {
      if (!["status", "assignee", "deadline"].includes(event.kind)) continue;
      const at = new Date(event.occurredAt).getTime();
      if (at < start || at >= end) continue;
      result.push({ ticketId: wp.id, kind: event.kind as DailyTimelineKind, at: event.occurredAt, from: event.before, to: event.after, actor: event.actor, owner: wp.assignee || "Unassigned", activityId: event.activityId, version: event.version });
    }
  }
  const unique = new Map<string, DailyTimelineEvent>();
  for (const event of result) unique.set(`${event.ticketId}:${event.activityId}:${event.version}:${event.kind}`, event);
  return [...unique.values()].sort((a, b) => a.at.localeCompare(b.at) || a.activityId - b.activityId || a.version - b.version || a.ticketId - b.ticketId || a.kind.localeCompare(b.kind));
}

const stageRank = new Map(CFD_STAGES.map((stage, index) => [stage.key, index]));
export function extractDailyEvents(
  workPackages: WorkPackage[],
  normalizedByTicket: ReadonlyMap<number, readonly NormalizedEvent[]>,
  range: DateRange,
  history: StatusHistoryById = new Map(),
): DailyEventResult {
  const start = new Date(`${range.from}T00:00:00+07:00`).getTime();
  const end = new Date(`${range.to}T00:00:00+07:00`).getTime();
  const inWindow = (at: string) => new Date(at).getTime() >= start && new Date(at).getTime() < end;
  const events: DailyEvent[] = [];
  const notCovered: number[] = [];
  for (const wp of workPackages) {
    const normalized = normalizedByTicket.get(wp.id) ?? [];
    if (!normalized.length && !history.has(wp.id)) notCovered.push(wp.id);
    const statuses = normalized.filter((event) => event.kind === "status");
    const add = (kind: DailyEventKind, at: string, from: string | null, to: string | null, actor?: PrincipalRef) => {
      if (inWindow(at)) events.push({ ticketId: wp.id, kind, at, from, to, actor });
    };
    add("created", wp.createdAt, null, null);
    const first = (predicate: (event: NormalizedEvent) => boolean) => statuses.find(predicate);
    const started = first((event) => event.after?.toLowerCase() === "in progress");
    if (started) add("started", started.occurredAt, started.before, started.after, started.actor);
    const devTarget = devHandoffStatuses(wp.type);
    const handoff = first((event) => devTarget.includes(event.after?.toLowerCase() ?? ""));
    if (handoff) add("devHandoff", handoff.occurredAt, handoff.before, handoff.after, handoff.actor);
    for (const event of statuses) {
      const fromStage = event.before ? getCfdStage(event.before) : undefined;
      const toStage = event.after ? getCfdStage(event.after) : undefined;
      const excluded = event.before?.toLowerCase() === "developed" && event.after?.toLowerCase() === "in reviewed";
      if (event.after?.toLowerCase() === "reopen") add("reopened", event.occurredAt, event.before, event.after, event.actor);
      if (!excluded && event.after?.toLowerCase() !== "reopen" && fromStage && toStage && (stageRank.get(toStage) ?? 0) < (stageRank.get(fromStage) ?? 0)) {
        add("returned", event.occurredAt, event.before, event.after, event.actor);
      }
    }
    const completed = resolveCompletionDate(wp, history);
    if (completed.source === "history") {
      const transition = [...(history.get(wp.id) ?? [])].reverse().find((item) => item.at === completed.at);
      add("completed", completed.at, null, transition?.status ?? null);
    } else add("completed", completed.at, null, wp.statusLabel ?? wp.status);
  }
  const deduped = new Map<string, DailyEvent>();
  for (const event of events) deduped.set(`${event.ticketId}:${event.kind}:${event.at}`, event);
  const ordered = [...deduped.values()].sort((a, b) => a.at.localeCompare(b.at) || a.ticketId - b.ticketId || a.kind.localeCompare(b.kind));
  return { events: ordered, distinctTicketCount: new Set(ordered.map((event) => event.ticketId)).size, eventCount: ordered.length, notCovered: [...new Set(notCovered)].sort((a, b) => a - b) };
}

