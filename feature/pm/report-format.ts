/** Number formatting shared by the PM report cards (Flow, Quality, Daily), so they read alike. */

/** "+3", "-2" or "0": a change, always with its sign when it is not zero. */
export function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

/** Share of a total as a whole percent; "0%" when the total is zero. */
export function percent(count: number, total: number): string {
  return total === 0 ? "0%" : `${Math.round((count / total) * 100)}%`;
}

/** Days as "3 d" or "2.5 d" (at most one decimal); `empty` when unknown. */
export function formatDays(days: number | null | undefined, empty = "—"): string {
  if (days === null || days === undefined) return empty;
  return `${Number.isInteger(days) ? days : days.toFixed(1)} d`;
}
