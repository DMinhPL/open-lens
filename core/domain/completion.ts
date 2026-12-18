import type { StatusHistoryById, StatusTransition, WorkPackage } from "@/core/domain/types";

export type CompletionSource = "history" | "fallback";
export interface CompletionResolution {
  at: string;
  source: CompletionSource;
}

export function isCompletedStatus(statusLabel?: string): boolean {
  const status = statusLabel?.trim().toLowerCase();
  return status === "done" || status === "developed" || status === "confirmed" || status === "closed";
}

export function resolveCompletionDate(wp: WorkPackage, history: StatusHistoryById = new Map()): CompletionResolution {
  const transitions = [...(history.get(wp.id) ?? [])].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  let runStart: StatusTransition | undefined;
  let inCompletedRun = false;
  for (const transition of transitions) {
    if (isCompletedStatus(transition.status)) {
      if (!inCompletedRun) runStart = transition;
      inCompletedRun = true;
    } else {
      inCompletedRun = false;
      runStart = undefined;
    }
  }
  return runStart && inCompletedRun ? { at: runStart.at, source: "history" } : { at: wp.closedAt ?? wp.updatedAt, source: "fallback" };
}

