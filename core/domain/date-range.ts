import { addLocalDays, addLocalMonths, formatLocalDate, localDateStart, REPORTING_TIME_ZONE } from "@/core/domain/local-time";
import type { DateRange, TrendGranularity } from "@/core/domain/types";

export const DEFAULT_RANGE_MONTHS = 3;
export const ALL_TIME_START = "2010-01-01";

const MS_PER_DAY = 1000 * 60 * 60 * 24;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Ranges up to ~3 months chart weekly, up to 2 years monthly, anything longer quarterly.
const WEEKLY_MAX_DAYS = 100;
const MONTHLY_MAX_DAYS = 731;

/** Today and the same day `months` months earlier, as local calendar dates. */
export function getLastMonthsRange(months: number, now = new Date()): DateRange {
  return {
    from: formatLocalDate(addLocalMonths(now, -months)),
    to: formatLocalDate(now),
  };
}

/** From `ALL_TIME_START` through today: the "All" preset, covering the whole OpenProject history. */
export function getAllTimeRange(now = new Date()): DateRange {
  return { from: ALL_TIME_START, to: formatLocalDate(now) };
}

export function getDefaultDateRange(now = new Date()): DateRange {
  return getLastMonthsRange(DEFAULT_RANGE_MONTHS, now);
}

/**
 * Calendar quarter (1–4) of `year`, with the end capped at today so the current quarter
 * doesn't extend into the future. `null` when the quarter hasn't started yet.
 */
export function getQuarterRange(quarter: 1 | 2 | 3 | 4, year: number, now = new Date()): DateRange | null {
  const from = `${year}-${String((quarter - 1) * 3 + 1).padStart(2, "0")}-01`;
  const quarterEndDate = new Date(Date.UTC(year, quarter * 3, 0));
  const quarterEnd = `${quarterEndDate.getUTCFullYear()}-${String(quarterEndDate.getUTCMonth() + 1).padStart(2, "0")}-${String(quarterEndDate.getUTCDate()).padStart(2, "0")}`;
  const today = formatLocalDate(now);
  if (from > today) return null;
  return { from, to: quarterEnd < today ? quarterEnd : today };
}

function parseIsoDateUtc(value: string): Date | null {
  if (!ISO_DATE_PATTERN.test(value)) return null;
  const date = localDateStart(value);
  // Rejects rollovers such as 2026-02-31, which `Date` silently turns into March 3rd.
  if (!date || Number.isNaN(date.getTime())) return null;
  return date;
}

export function isValidDateRange(range: { from?: string | null; to?: string | null }): range is DateRange {
  if (!range.from || !range.to) return false;
  const from = parseIsoDateUtc(range.from);
  const to = parseIsoDateUtc(range.to);
  return from !== null && to !== null && from <= to;
}

/** Reads `from`/`to` query params (default range when both are absent); `null` when they're invalid. */
export function parseDateRangeParams(params: URLSearchParams): DateRange | null {
  const range = { from: params.get("from"), to: params.get("to") };
  if (!range.from && !range.to) return getDefaultDateRange();
  return isValidDateRange(range) ? range : null;
}

/** Asia/Ho_Chi_Minh bounds: `start` is local midnight of `from`, `end` is next local midnight (exclusive). */
export function getDateRangeBounds(range: DateRange): { start: Date; end: Date } {
  const start = localDateStart(range.from)!;
  return { start, end: addLocalDays(localDateStart(range.to)!, 1) };
}

/** True when the ISO timestamp falls on any day between `range.from` and `range.to`, inclusive. */
export function isWithinDateRange(value: string | null | undefined, range: DateRange): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;

  const { start, end } = getDateRangeBounds(range);
  return date >= start && date < end;
}

export function getTrendGranularity(range: DateRange): TrendGranularity {
  const { start, end } = getDateRangeBounds(range);
  const days = Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
  if (days <= WEEKLY_MAX_DAYS) return "week";
  if (days <= MONTHLY_MAX_DAYS) return "month";
  return "quarter";
}

function formatDay(value: string, withYear: boolean) {
  return localDateStart(value)!.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: withYear ? "numeric" : undefined,
    timeZone: REPORTING_TIME_ZONE,
  });
}

/** Compact label such as "12 Jul – 12 Oct 2026", repeating the year only when it differs. */
export function formatDateRangeLabel(range: DateRange): string {
  if (range.from === range.to) return formatDay(range.from, true);
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4);
  return `${formatDay(range.from, !sameYear)} – ${formatDay(range.to, true)}`;
}
