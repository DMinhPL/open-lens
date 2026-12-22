/**
 * Nearest-rank percentile: sort ascending, take rank ceil(p × n). The same rule Flow Analytics and
 * Quality use, so P50/P85 agree wherever they are shown. `null` for an empty sample.
 */
export function nearestRankPercentile(values: readonly number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? null;
}
