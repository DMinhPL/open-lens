import assert from "node:assert/strict";
import { isWithinDateRange } from "@/core/domain/date-range";
import { formatLocalDate, localDateStart } from "@/core/domain/local-time";
import { getDeadlineUrgency } from "@/core/domain/work-package-filters";

const range = { from: "2026-03-02", to: "2026-03-02" };
assert.equal(isWithinDateRange("2026-03-02T16:59:00Z", range), true);
assert.equal(isWithinDateRange("2026-03-02T17:00:00Z", range), false);
assert.equal(formatLocalDate(new Date("2026-03-02T16:59:00Z")), "2026-03-02");
assert.equal(formatLocalDate(new Date("2026-03-02T17:00:00Z")), "2026-03-03");

const monday = localDateStart("2026-03-02")!;
assert.equal(formatLocalDate(monday), "2026-03-02");
assert.equal(getDeadlineUrgency("2026-03-03", false, 0, new Date("2026-03-03T16:59:00Z")), "soon");
assert.equal(getDeadlineUrgency("2026-03-03", false, 0, new Date("2026-03-03T17:00:00Z")), "overdue");

console.log("local-time fixtures passed");
