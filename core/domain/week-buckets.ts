import { getDateRangeBounds } from "@/core/domain/date-range";
import { addLocalDays, startOfLocalDay } from "@/core/domain/local-time";
import type { DateRange } from "@/core/domain/types";

const REPORTING_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Ho_Chi_Minh, no daylight saving

/** Monday 00:00 (Asia/Ho_Chi_Minh) of the local week containing `date`. Same rule as Flow Analytics' weekly buckets. */
export function startOfLocalWeek(date: Date): Date {
  const day = startOfLocalDay(date);
  const weekday = new Date(day.getTime() + REPORTING_OFFSET_MS).getUTCDay();
  return addLocalDays(day, -((weekday + 6) % 7));
}

export interface LocalWeekBucket {
  /** Monday 00:00 local: the calendar week. */
  start: Date;
  /** Next Monday 00:00 local. */
  end: Date;
  /** Part of the week inside the range: what the bucket actually counts. */
  from: Date;
  to: Date;
  /** The range clips the week, or the week has not ended yet. */
  partial: boolean;
}

/**
 * Monday-start local calendar weeks covering the range, stopping at the current week (decision D4).
 * Edge weeks are clipped to the range and flagged partial, as is the week still in progress.
 */
export function localWeekBuckets(range: DateRange, now: Date = new Date()): LocalWeekBucket[] {
  const { start: rangeStart, end: rangeEnd } = getDateRangeBounds(range);
  const buckets: LocalWeekBucket[] = [];
  for (let start = startOfLocalWeek(rangeStart); start < rangeEnd && start <= now; start = addLocalDays(start, 7)) {
    const end = addLocalDays(start, 7);
    buckets.push({
      start,
      end,
      from: start < rangeStart ? rangeStart : start,
      to: end > rangeEnd ? rangeEnd : end,
      partial: start < rangeStart || end > rangeEnd || end > now,
    });
  }
  return buckets;
}
