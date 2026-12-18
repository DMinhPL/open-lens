import assert from "node:assert/strict";
import { capacityLoad } from "../core/domain/capacity";
assert.deepEqual(capacityLoad(65, 40), { available: true, percent: 162.5 });
assert.deepEqual(capacityLoad(10, 0), { available: false, reason: "capacity is zero or unknown" });
assert.deepEqual(capacityLoad(null, 40), { available: false, reason: "remaining effort is unknown" });
console.log("GREEN: capacity checks passed");
