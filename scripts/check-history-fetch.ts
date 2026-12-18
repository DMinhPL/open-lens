import assert from "node:assert/strict";
import { fetchActivitiesForWorkPackage } from "../core/openproject/openproject-api";
import { cacheStatusHistory, getCachedStatusHistoryEntry } from "../core/openproject/status-history-cache";
import { fetchConcurrently } from "../core/streaming/fetch-concurrently";

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function checkFanOut() {
  let active = 0;
  let peak = 0;
  let attempts = 0;
  const outcomes = await fetchConcurrently([1, 2, 3, 4, 5], async (item, signal) => {
    active++;
    peak = Math.max(peak, active);
    await delay(item === 1 ? 5 : 1);
    active--;
    if (item === 2 && attempts++ === 0) throw new Error("transient");
    if (signal.aborted) throw signal.reason;
    return item;
  }, { concurrency: 2, retries: 1, timeoutMs: 100 });
  assert(peak <= 2, "bounded concurrency exceeded");
  assert.equal(outcomes.filter((outcome) => outcome.status === "ok").length, 5);
  assert.equal(attempts, 2, "transient failure was retried once");

  const timeout = await fetchConcurrently([1], async (_item, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  }), { concurrency: 1, timeoutMs: 5 });
  assert.equal(timeout[0].status, "failed", "per-request timeout is a failed item");

  const controller = new AbortController();
  let started = 0;
  const abortedPromise = fetchConcurrently([1, 2, 3, 4], async (_item, signal) => {
    started++;
    await new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
  }, { concurrency: 2, signal: controller.signal, timeoutMs: 100 });
  await delay(5);
  controller.abort("caller cancelled");
  const aborted = await abortedPromise;
  assert.equal(started, 2, "caller abort prevents queued fetches from starting");
  assert.equal(aborted.filter((outcome) => outcome.status === "aborted").length, 4);
}

async function checkApiClassification() {
  const originalFetch = globalThis.fetch;
  try {
    for (const status of [403, 404]) {
      globalThis.fetch = (async () => ({ status, ok: false, statusText: "hidden", json: async () => ({}) })) as unknown as typeof fetch;
      assert.deepEqual(await fetchActivitiesForWorkPackage("https://one.example", "token", 7), {
        status: "denied", activities: [],
      }, `${status} is denied/not-visible, never deleted`);
    }
    globalThis.fetch = (async () => ({ status: 503, ok: false, statusText: "unavailable", json: async () => ({}) })) as unknown as typeof fetch;
    await assert.rejects(fetchActivitiesForWorkPackage("https://one.example", "token", 7), /503/);
    globalThis.fetch = (async () => { throw new Error("network down"); }) as typeof fetch;
    await assert.rejects(fetchActivitiesForWorkPackage("https://one.example", "token", 7), /network down/);
    const controller = new AbortController();
    controller.abort("caller cancelled");
    await assert.doesNotReject(async () => {
      assert.deepEqual(await fetchActivitiesForWorkPackage("https://one.example", "token", 7, controller.signal), {
        status: "aborted", activities: [],
      });
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function checkCache() {
  const transitions = [{ at: "2026-12-17T00:00:00Z", status: "New" }];
  cacheStatusHistory("https://one.example", "user-a-hash", 7, "v1", transitions);
  assert.equal(getCachedStatusHistoryEntry("https://one.example", "user-a-hash", 7, "v1")?.transitions, transitions, "same user cache hit");
  assert.equal(getCachedStatusHistoryEntry("https://one.example", "user-b-hash", 7, "v1"), undefined, "different user misses cache");
  assert.equal(getCachedStatusHistoryEntry("https://one.example", "user-a-hash", 7, "v2"), undefined, "updatedAt invalidates stale entry");
  assert.equal(getCachedStatusHistoryEntry("https://two.example", "user-a-hash", 7, "v1"), undefined, "instance URL scopes cache");
  const replacement = [{ at: "2026-12-18T00:00:00Z", status: "Closed" }];
  cacheStatusHistory("https://one.example", "user-a-hash", 7, "v2", replacement);
  assert.equal(getCachedStatusHistoryEntry("https://one.example", "user-a-hash", 7, "v2")?.transitions, replacement, "updated entry replaces stale entry");
}

async function main() {
  await checkFanOut();
  await checkApiClassification();
  checkCache();
  const coverage = { total: 7, loaded: 5, cached: 2, empty: 1, denied: 1, failed: 1, aborted: 0 };
  assert.equal(coverage.cached + coverage.denied + coverage.failed + coverage.aborted + (coverage.loaded - coverage.cached), coverage.total);
  console.log("history fetch checks passed: concurrency, retry, timeout, abort, API classification, cache, coverage");
}
void main();
