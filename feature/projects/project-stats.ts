/**
 * Projects page: per-project counts of the signed-in user's own tickets (the `?mine=true` list the
 * app already loads), so each project card shows where the user's work sits without new requests.
 */
import { isOverdue } from "@/core/domain/pm-stats";
import { getStatusGroup, type StatusGroup } from "@/core/domain/status-groups";
import type { OpenProjectProjectSummary, OpenProjectStatus, WorkPackage } from "@/core/domain/types";

/** Unfinished groups, in workflow order: the segments of a card's status bar. */
export const UNFINISHED_GROUPS = ["open", "pending", "inProgress", "review"] as const satisfies readonly StatusGroup[];
export type UnfinishedGroup = (typeof UNFINISHED_GROUPS)[number];

export interface ProjectTicketStats {
  /** Unfinished tickets per status group. */
  byGroup: Record<UnfinishedGroup, number>;
  /** Open + Pending + In progress + QC. Done and Cancelled are not counted. */
  unfinished: number;
  /** Past the deadline while development is not finished (same rule as the Overdue cards). */
  overdue: number;
  done: number;
}

export function emptyProjectTicketStats(): ProjectTicketStats {
  return { byGroup: { open: 0, pending: 0, inProgress: 0, review: 0 }, unfinished: 0, overdue: 0, done: 0 };
}

function projectKeyOf(workPackage: WorkPackage, idByName: Map<string, number>): number | undefined {
  return workPackage.projectId ?? idByName.get(workPackage.project);
}

/** Counts per project id. Projects without tickets are absent; use {@link emptyProjectTicketStats}. */
export function computeProjectTicketStats(
  workPackages: readonly WorkPackage[],
  projects: readonly OpenProjectProjectSummary[],
  statuses: OpenProjectStatus[] | null | undefined,
): Map<number, ProjectTicketStats> {
  const idByName = new Map(projects.map((project) => [project.name, project.id]));
  const stats = new Map<number, ProjectTicketStats>();
  for (const workPackage of workPackages) {
    const projectId = projectKeyOf(workPackage, idByName);
    if (projectId === undefined) continue;
    const entry = stats.get(projectId) ?? emptyProjectTicketStats();
    const group = getStatusGroup(workPackage.statusLabel ?? workPackage.status, statuses);
    if (group === "done") entry.done += 1;
    else if (group !== "cancelled") {
      entry.byGroup[group] += 1;
      entry.unfinished += 1;
      if (isOverdue(workPackage, group)) entry.overdue += 1;
    }
    stats.set(projectId, entry);
  }
  return stats;
}

/** Lowercases and strips diacritics, so "du an" matches "Dự Án" (same rule as the project picker). */
export function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}
