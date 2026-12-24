import assert from "node:assert/strict";
import { getAllTimeRange, getLastMonthsRange } from "@/core/domain/date-range";
import { formatLocalDate } from "@/core/domain/local-time";
import { computeTrend } from "@/core/domain/stats";

// Month and quarter buckets must step on the Asia/Ho_Chi_Minh calendar. Stepping the UTC month of
// local midnight on the 1st (which is 17:00 UTC on the previous day) used to stall on the 31st, so
// "Last 6 months" looped forever and froze the page.
const now = new Date("2026-12-23T05:00:00Z");

const sixMonths = computeTrend([], getLastMonthsRange(6, now), new Map(), now);
assert.deepEqual(
  sixMonths.map((point) => point.label),
  ["Jun 26", "Jul 26", "Aug 26", "Sep 26", "Oct 26", "Nov 26", "Dec 26"],
);
for (const point of sixMonths) assert.equal(formatLocalDate(new Date(point.periodStart)).slice(8), "01");
assert.equal(sixMonths[0].partial, true);
assert.equal(sixMonths.at(-1)!.partial, true);
assert.equal(sixMonths[1].partial, false);

const twelveMonths = computeTrend([], getLastMonthsRange(12, now), new Map(), now);
assert.equal(twelveMonths.length, 13);

const quarters = computeTrend([], getLastMonthsRange(30, now), new Map(), now);
const quarterLabels = quarters.map((point) => point.label);
assert.equal(new Set(quarterLabels).size, quarterLabels.length, `duplicate quarter buckets: ${quarterLabels.join(", ")}`);
assert.equal(quarterLabels[0], "Q2 2024");
assert.equal(quarterLabels.at(-1), "Q4 2026");
assert.equal(quarterLabels.length, 11);

const allTime = computeTrend([], getAllTimeRange(now), new Map(), now);
assert.equal(new Set(allTime.map((point) => point.label)).size, allTime.length);

console.log("check-trend-buckets: ok");
