/** Reporting calendar used by domain metrics and deadline warnings. */
export const REPORTING_TIME_ZONE = "Asia/Ho_Chi_Minh";
const REPORTING_OFFSET_MS = 7 * 60 * 60 * 1000;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parts(date: Date): { year: number; month: number; day: number } {
  const values = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORTING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return {
    year: Number(values.find((part) => part.type === "year")?.value),
    month: Number(values.find((part) => part.type === "month")?.value),
    day: Number(values.find((part) => part.type === "day")?.value),
  };
}

export function formatLocalDate(date: Date): string {
  const { year, month, day } = parts(date);
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

/** Converts a reporting-calendar date to its instant at local midnight. Vietnam has no DST. */
export function localDateStart(value: string): Date | null {
  if (!ISO_DATE_PATTERN.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (utcDate.getUTCFullYear() !== year || utcDate.getUTCMonth() !== month - 1 || utcDate.getUTCDate() !== day) return null;
  return new Date(utcDate.getTime() - REPORTING_OFFSET_MS);
}

export function startOfLocalDay(date: Date): Date {
  return localDateStart(formatLocalDate(date))!;
}

export function addLocalDays(date: Date, days: number): Date {
  const local = localDateStart(formatLocalDate(date))!;
  const shifted = new Date(local.getTime() + REPORTING_OFFSET_MS);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return localDateStart(shifted.toISOString().slice(0, 10))!;
}

export function addLocalMonths(date: Date, months: number): Date {
  const local = localDateStart(formatLocalDate(date))!;
  const shifted = new Date(local.getTime() + REPORTING_OFFSET_MS);
  shifted.setUTCMonth(shifted.getUTCMonth() + months);
  return localDateStart(shifted.toISOString().slice(0, 10))!;
}

export function localDateLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: REPORTING_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** customField25 remains authoritative when present, including malformed values. */
export function effectiveDeadline(workPackage: { customField25?: string | null; dueDate?: string | null }): string | null {
  return workPackage.customField25?.trim() || workPackage.dueDate || null;
}
