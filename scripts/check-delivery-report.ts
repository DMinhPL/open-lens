import assert from "node:assert/strict";
import { computeDeliveryReport, deliveryRatePercent, filterDeliveryReport, formatDeliveryRate } from "@/core/domain/delivery-report";
import { formatLocalDate } from "@/core/domain/local-time";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import type { WorkPackage } from "@/core/domain/types";

const RANGE = { from: "2026-01-01", to: "2026-01-31" };
const wp = (id: number, deadline?: string, over: Partial<WorkPackage> = {}): WorkPackage => ({ id, subject: `T${id}`, type: "Task", status: "Closed", statusLabel: "Done", priority: "Normal", project: "P", assignee: "A", author: "A", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-10T00:00:00Z", percentDone: 100, customField25: deadline, ...over });
let activity = 0;
const e = (wpId: number, at: string, after: string | null, kind: "status" | "deadline" = "status", before: string | null = null): NormalizedEvent => ({ activityId: ++activity, version: 1, wpId, occurredAt: at, kind, before, after, actor: { state: "known", id: 1, name: "A", href: "" }, provenance: { source: "activity-raw-text", mappingVersion: "fixture" }, ...(kind === "deadline" ? { deadlineField: "releaseDev" as const } : {}) });

// --- Existing fixture: T23 baseline vs proxy separation and slippage --------------------------------
{
  const items = [wp(23, "2026-01-25"), wp(17)];
  const normalized = new Map<number, readonly NormalizedEvent[]>([[23, [e(23, "2026-01-02T00:00:00Z", "2026-01-20", "deadline"), e(23, "2026-01-03T00:00:00Z", "In Progress"), e(23, "2026-01-20T12:00:00Z", "2026-01-25", "deadline", "2026-01-20"), e(23, "2026-01-26T12:00:00Z", "Done")]], [17, [e(17, "2026-01-03T00:00:00Z", "In Progress"), e(17, "2026-01-05T00:00:00Z", "Done")]]]);
  const report = computeDeliveryReport(items, RANGE, normalized);
  assert.equal(report.baseline.n, 1); assert.equal(report.baseline.onTime, 0); assert.equal(report.proxy.n, 0); assert.equal(report.noDeadlineExcluded, 1); assert.equal(report.slippage.slippedItems, 1);
}

// --- R2 (audit C2): deadline at first In Progress is reconstructed, never today's value ------------
{
  // T30: no deadline when work started; it was first set after start -> proxy, not baseline.
  // T31: deadline existed at start (2026-01-15) and was moved after start -> baseline on the ORIGINAL date.
  // T32: deadline set before start and never changed -> baseline.
  const items = [wp(30, "2026-01-20"), wp(31, "2026-01-20"), wp(32, "2026-01-20")];
  const normalized = new Map<number, readonly NormalizedEvent[]>([
    [30, [e(30, "2026-01-03T00:00:00Z", "In Progress"), e(30, "2026-01-05T00:00:00Z", "2026-01-20", "deadline", null), e(30, "2026-01-18T03:00:00Z", "Done")]],
    [31, [e(31, "2026-01-03T00:00:00Z", "In Progress"), e(31, "2026-01-10T00:00:00Z", "2026-01-20", "deadline", "2026-01-15"), e(31, "2026-01-18T03:00:00Z", "Done")]],
    [32, [e(32, "2026-01-02T00:00:00Z", "2026-01-20", "deadline", null), e(32, "2026-01-03T00:00:00Z", "In Progress"), e(32, "2026-01-18T03:00:00Z", "Done")]],
  ]);
  const report = computeDeliveryReport(items, RANGE, normalized);
  const item = (id: number) => report.items.find((x) => x.id === id)!;
  assert.equal(item(30).originalDeadline, null, "T30 had no deadline at start");
  assert.equal(item(30).baselineEligible, false, "T30 must not be baseline");
  assert.equal(item(30).proxyEligible, true, "T30 falls to the current-deadline proxy");
  assert.equal(item(31).originalDeadline, "2026-01-15", "T31 keeps the deadline in effect at start");
  assert.equal(item(31).baselineEligible, true);
  assert.equal(item(31).onTimeBaseline, false, "T31 finished after its original deadline");
  assert.equal(item(31).slipDays, 5);
  assert.equal(item(32).baselineEligible, true);
  assert.equal(item(32).onTimeBaseline, true);
  assert.equal(report.baseline.n, 2); assert.equal(report.proxy.n, 1); assert.equal(report.slippage.slippedItems, 1);
}

// --- R1 (audit C1): development overdue uses the card rule, Task/Bug only, local day ---------------
{
  const past = "2020-01-01";
  const today = formatLocalDate(new Date());
  const open = (id: number, statusLabel: string, over: Partial<WorkPackage> = {}) => wp(id, past, { statusLabel, percentDone: 0, ...over });
  const items = [
    open(40, "Open"), // counted
    open(41, "Pending", { type: "Bug" }), // counted
    open(42, "In Progress", { assignee: "B" }), // counted, other member
    open(43, "Confirmed", { type: "Bug" }), // finished -> not overdue
    open(44, "Cancelled", { type: "Bug" }), // cancelled -> not overdue
    open(45, "Rejected"), // cancelled -> not overdue
    open(46, "In Reviewed"), // QC -> not overdue
    open(47, "Testing"), // QC -> not overdue
    open(48, "Open", { type: "User story" }), // out of Task/Bug scope
    wp(49, today, { statusLabel: "In Progress", percentDone: 0 }), // due today -> not overdue yet
    wp(50, undefined, { statusLabel: "Open", percentDone: 0 }), // no deadline -> not overdue
  ];
  const report = computeDeliveryReport(items, RANGE, new Map());
  assert.deepEqual(report.overdueOpenTickets.map((t) => t.id).sort(), [40, 41, 42]);
  assert.equal(report.overdueOpen, 3);
  const memberA = filterDeliveryReport(report, "A");
  assert.equal(memberA.overdueOpen, 2, "member view counts only the member's own overdue work");
  assert.deepEqual(memberA.overdueOpenTickets.map((t) => t.id).sort(), [40, 41]);
}

// --- R3: rate percentages, N/A at zero denominators -------------------------------------------------
assert.equal(deliveryRatePercent({ onTime: 34, n: 112 }), 30);
assert.equal(deliveryRatePercent({ onTime: 14, n: 47 }), 30);
assert.equal(deliveryRatePercent({ onTime: 0, n: 5 }), 0);
assert.equal(deliveryRatePercent({ onTime: 0, n: 0 }), null);
// --- Range is whole Asia/Ho_Chi_Minh days (UTC+7), not UTC days -------------------------------------
{
  // T40: Done 1 Feb 03:00 local = 31 Jan 20:00 UTC -> outside January (it used to count).
  // T41: Done 1 Jan 05:00 local = 31 Dec 22:00 UTC -> inside January (it used to be dropped).
  const items = [wp(40, "2026-02-10"), wp(41, "2026-01-10")];
  const normalized = new Map<number, readonly NormalizedEvent[]>([
    [40, [e(40, "2026-01-20T00:00:00Z", "In Progress"), e(40, "2026-01-31T20:00:00Z", "Done")]],
    [41, [e(41, "2025-12-20T00:00:00Z", "In Progress"), e(41, "2025-12-31T22:00:00Z", "Done")]],
  ]);
  const ids = computeDeliveryReport(items, RANGE, normalized).items.map((x) => x.id);
  assert.deepEqual(ids, [41], "completions are counted by the local day they happened");
}

assert.equal(formatDeliveryRate({ onTime: 34, n: 112 }), "34 / 112 (30%)");
assert.equal(formatDeliveryRate({ onTime: 0, n: 0 }), "N/A (no eligible tickets)");
assert.equal(formatDeliveryRate(undefined), "-");

console.log("delivery report fixtures passed: baseline/proxy separation, deadline-at-start reconstruction, development overdue, rate percentages, local-day range");
