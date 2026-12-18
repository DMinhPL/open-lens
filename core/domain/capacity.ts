export type CapacityLoad = { available: true; percent: number } | { available: false; reason: string };

/** Pure future-capacity calculation. The current UI deliberately has no approved capacity source. */
export function capacityLoad(remainingHours: number | null | undefined, availableHours: number | null | undefined): CapacityLoad {
  if (availableHours === null || availableHours === undefined || availableHours <= 0) return { available: false, reason: "capacity is zero or unknown" };
  if (remainingHours === null || remainingHours === undefined || !Number.isFinite(remainingHours)) return { available: false, reason: "remaining effort is unknown" };
  return { available: true, percent: (remainingHours / availableHours) * 100 };
}
