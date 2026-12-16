import { getStatusGroup, type StatusGroup } from "@/core/domain/status-groups";
import type { OpenProjectStatus, WorkPackage } from "@/core/domain/types";

/** A warehouse zone: one status group, shown as a column of packages. */
export interface WarehouseZone {
  group: StatusGroup;
  code: string; // short aisle code painted on the zone header, e.g. "A1"
  name: string;
  hint: string; // what the zone means in ticket terms
  color: string; // accent for the zone header, tape and route stop
  /** Part of the main Inbound → Shipped route shown in the conveyor strip. */
  onRoute: boolean;
}

/** Zones in the order a package moves through the warehouse. */
export const WAREHOUSE_ZONES: WarehouseZone[] = [
  { group: "open", code: "A1", name: "Inbound dock", hint: "Open: received, not started", color: "#0ea5e9", onRoute: true },
  { group: "pending", code: "A2", name: "Holding bay", hint: "Pending: waiting on someone", color: "#a855f7", onRoute: false },
  { group: "inProgress", code: "B1", name: "Packing floor", hint: "In progress: being worked on", color: "#6366f1", onRoute: true },
  { group: "review", code: "C1", name: "QC inspection", hint: "Resolved / In Reviewed: QC checking", color: "#f59e0b", onRoute: true },
  { group: "done", code: "D1", name: "Shipped", hint: "Developed / Done: delivered", color: "#10b981", onRoute: true },
  { group: "cancelled", code: "R1", name: "Returns", hint: "Cancelled / Rejected: pulled from stock", color: "#71717a", onRoute: false },
];

/** Shipping service for a priority: how urgently the package must move. */
export type HandlingClass = "express" | "priority" | "standard" | "economy";

export function getHandlingClass(priority: string): HandlingClass {
  const value = priority.trim().toLowerCase();
  if (value === "immediate" || value === "urgent" || value === "critical") return "express";
  if (value === "high") return "priority";
  if (value === "low") return "economy";
  return "standard";
}

/** Sorts work packages into warehouse zones, keeping each zone's incoming order. */
export function groupIntoZones(
  workPackages: WorkPackage[],
  statuses: OpenProjectStatus[] | null | undefined,
): Map<StatusGroup, WorkPackage[]> {
  const zones = new Map<StatusGroup, WorkPackage[]>(WAREHOUSE_ZONES.map((zone) => [zone.group, []]));
  for (const workPackage of workPackages) {
    const group = getStatusGroup(workPackage.statusLabel ?? workPackage.status, statuses);
    zones.get(group)?.push(workPackage);
  }
  return zones;
}

/**
 * Decorative barcode bar widths (1–3) for a ticket id: a start guard, two bars per digit, and an end guard.
 * Purely visual; the readable #id is printed under it.
 */
export function barcodeBars(id: number): number[] {
  const digits = String(id).split("").map(Number);
  return [1, 1, ...digits.flatMap((digit) => [(digit % 3) + 1, ((digit + 1) % 2) + 1]), 1, 1];
}

/**
 * Whole UTC days from today to a yyyy-MM-dd ship-by date: negative when late, 0 when due today.
 * Same day arithmetic as getDeadlineUrgency, so the count agrees with the late/soon flag.
 */
export function daysUntilShipBy(date: string | null | undefined, now = new Date()): number | null {
  if (!date) return null;
  const deadline = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(deadline.getTime())) return null;
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((deadline.getTime() - todayUtc) / (1000 * 60 * 60 * 24));
}

/** Short alarm text for a late or nearly-late parcel, e.g. "3 days late" or "Due today". */
export function describeShipBy(days: number): string {
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} late`;
  if (days === 0) return "Due today";
  return `Due in ${days} day${days === 1 ? "" : "s"}`;
}
