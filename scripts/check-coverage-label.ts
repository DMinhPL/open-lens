import assert from "node:assert/strict";
import { completionFallbackLabel, flowHistoryCoverageLabel } from "../core/domain/coverage-label";
import type { FlowHistoryCoverage } from "../core/domain/types";

const base: FlowHistoryCoverage = {
  loaded: 10, total: 10, complete: 10, empty: 0, denied: 0, failed: 0,
  unsupported: 0, partial: 0, aborted: 0, terminal: "complete",
};
const label = (coverage: FlowHistoryCoverage) => flowHistoryCoverageLabel(coverage).label;

assert.equal(label(base), "History: 10/10 tickets");
assert.equal(flowHistoryCoverageLabel(base).tone, "verified");
assert.equal(label({ ...base, total: 0, loaded: 0 }), "History: no Task/Bug tickets");
assert.match(label({ ...base, loaded: 7, denied: 3, terminal: "partial" }), /History partial: 7\/10 tickets/);
assert.match(label({ ...base, loaded: 7, partial: 3, terminal: "partial" }), /History partial: 7\/10 tickets/);
assert.match(label({ ...base, empty: 2, complete: 8 }), /History empty: 8\/10 tickets/);
assert.equal(label({ ...base, loaded: 0, unsupported: 10, terminal: "unsupported" }), "History unavailable — estimated");
assert.equal(label({ ...base, loaded: 0, failed: 1, terminal: "error" }), "History failed — estimated");
assert.match(flowHistoryCoverageLabel({ ...base, loaded: 7, failed: 3, terminal: "partial" }).label, /History partial: 7\/10 tickets/);
assert.match(flowHistoryCoverageLabel({ ...base, loaded: 7, failed: 3, terminal: "partial" }).detail ?? "", /3 failed/);
assert.equal(flowHistoryCoverageLabel(undefined, { loading: true }).label, "Loading history…");
assert.equal(completionFallbackLabel(0), null);
assert.deepEqual(completionFallbackLabel(2), { label: "2 completion dates estimated", tone: "estimated" });
console.log("coverage label checks passed");
