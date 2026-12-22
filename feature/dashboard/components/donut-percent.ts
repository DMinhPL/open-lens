/** Share of a donut slice, rounded to a whole percent; "<1%" keeps tiny slices from reading as 0%. */
export function slicePercent(count: number, total: number): string {
  if (total <= 0) return "0%";
  const percent = (count / total) * 100;
  if (count > 0 && percent < 1) return "<1%";
  return `${Math.round(percent)}%`;
}
