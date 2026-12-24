/**
 * Checks the client side of streamed reports end to end, without a browser or server: a real
 * Redux store with the real `reportStream` endpoint, reading from a fake SSE `fetch`.
 *
 * Run: npx tsx scripts/check-report-stream.ts
 */
import assert from "node:assert/strict";
import { configureStore } from "@reduxjs/toolkit";
import { openLensApi } from "@/core/api/api-slice";
import { isCancelledStreamError, reportStreamApi, reportStreamKey, type ReportStreamArg } from "@/core/api/report-stream-api";
import { defineReportStream } from "@/core/streaming/report-stream";
import streamProgress, { selectStreamProgress } from "@/core/streaming/stream-progress-slice";

// ── Fake SSE server ──────────────────────────────────────────────────────────────────────────
type Frame = { data: unknown; receivedCount: number; totalCount: number; done: boolean };
type Step = Frame | { error: string } | "pause";

const encoder = new TextEncoder();
let fetchCount = 0;
let script: Step[] = [];
let resumePaused: (() => void) | null = null;

/** Lets a paused stream continue. */
function resume() {
  const resolve = resumePaused;
  resumePaused = null;
  resolve?.();
}

globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
  fetchCount += 1;
  const steps = [...script];
  const signal = init?.signal ?? undefined;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      signal?.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")));
      for (const step of steps) {
        if (signal?.aborted) return;
        if (step === "pause") {
          await new Promise<void>((resolve) => (resumePaused = resolve));
          continue;
        }
        const text = "error" in step
          ? `event: error\ndata: ${JSON.stringify(step)}\n\n`
          : `data: ${JSON.stringify(step)}\n\n`;
        controller.enqueue(encoder.encode(text));
      }
      if (!signal?.aborted) controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}) as typeof fetch;

const frame = (n: number, total: number, done = false): Frame => ({ data: { n }, receivedCount: n, totalCount: total, done });
const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

// ── Store under test ─────────────────────────────────────────────────────────────────────────
const store = configureStore({
  reducer: { [openLensApi.reducerPath]: openLensApi.reducer, streamProgress },
  middleware: (getDefault) => getDefault().concat(openLensApi.middleware),
});
const endpoint = reportStreamApi.endpoints.reportStream;
const entry = (arg: ReportStreamArg) => endpoint.select(arg)(store.getState() as never);
const progressOf = (arg: ReportStreamArg) => selectStreamProgress(store.getState() as never, reportStreamKey(arg));

async function main() {
  // 1. Descriptor URLs: params in order, empty values dropped, values encoded.
  const memberStream = defineReportStream<unknown, { projectId: number; member: string; team?: string | null }>({
    path: "/api/x-stream",
    params: (q) => ({ projectId: q.projectId, member: q.member, team: q.team }),
    freshForSeconds: 60,
  });
  assert.equal(memberStream.url({ projectId: 7, member: "Minh Pham & co", team: null }), "/api/x-stream?projectId=7&member=Minh+Pham+%26+co");

  // 2. First load: frames show up as progress, then the final report is cached and progress cleared.
  const arg: ReportStreamArg = { url: "/api/flow-stream?projectId=1", scope: "live|user:1" };
  script = [frame(1, 2), "pause", frame(2, 2, true)];
  const first = store.dispatch(endpoint.initiate(arg));
  await tick();
  assert.deepEqual(progressOf(arg), { receivedCount: 1, totalCount: 2, partial: { n: 1 }, failed: false });
  assert.equal(entry(arg).isLoading, true);
  resume();
  await first;
  assert.deepEqual(entry(arg).data?.data, { n: 2 });
  assert.equal(entry(arg).data?.totalCount, 2);
  assert.equal(progressOf(arg), undefined);
  assert.equal(fetchCount, 1);

  // 3. Coming back while fresh: served from the cache, no new stream.
  await store.dispatch(endpoint.initiate(arg));
  assert.equal(fetchCount, 1);

  // 4. Refresh: the cached report stays visible while the new stream runs, then is replaced.
  script = [frame(5, 6), "pause", frame(6, 6, true)];
  const refresh = store.dispatch(endpoint.initiate(arg, { forceRefetch: true }));
  await tick();
  assert.equal(entry(arg).status, "pending");
  assert.deepEqual(entry(arg).data?.data, { n: 2 });
  assert.equal(progressOf(arg)?.receivedCount, 5);
  resume();
  await refresh;
  assert.deepEqual(entry(arg).data?.data, { n: 6 });
  assert.equal(fetchCount, 2);

  // 5. Server error mid-stream: the error is reported and the partial report kept for display.
  const failing: ReportStreamArg = { url: "/api/flow-stream?projectId=2", scope: "live|user:1" };
  script = [frame(3, 9), { error: "OpenProject timed out" }];
  await store.dispatch(endpoint.initiate(failing));
  assert.equal((entry(failing).error as { message: string }).message, "OpenProject timed out");
  assert.deepEqual(progressOf(failing), { receivedCount: 3, totalCount: 9, partial: { n: 3 }, failed: true });

  // 6. Cancelling: an aborted stream is flagged as aborted (not a failure) and leaves no progress behind.
  const cancelled: ReportStreamArg = { url: "/api/flow-stream?projectId=3", scope: "live|user:1" };
  script = [frame(1, 4), "pause", frame(4, 4, true)];
  const running = store.dispatch(endpoint.initiate(cancelled));
  await tick();
  running.abort();
  await running.catch(() => undefined);
  resume();
  await tick();
  assert.equal(isCancelledStreamError(entry(cancelled).error), true);
  assert.equal(isCancelledStreamError(entry(failing).error), false);
  assert.equal(progressOf(cancelled), undefined);

  // 7. Another user (or data source) never gets this user's cached report.
  const otherUser: ReportStreamArg = { ...arg, scope: "live|user:2" };
  script = [frame(1, 1, true)];
  const before = fetchCount;
  await store.dispatch(endpoint.initiate(otherUser));
  assert.equal(fetchCount, before + 1);
  assert.deepEqual(entry(otherUser).data?.data, { n: 1 });
  assert.deepEqual(entry(arg).data?.data, { n: 6 });

  // 8. A full API reset also clears leftover progress (e.g. the failed partial from step 5).
  store.dispatch(openLensApi.util.resetApiState());
  assert.equal(progressOf(failing), undefined);
  assert.equal(entry(arg).data, undefined);

  console.log("GREEN: report stream checks passed (progress, cache hit, refresh, error, abort, scope, reset)");
  process.exit(0);
}

main().catch((error) => {
  console.error("RED:", error);
  process.exit(1);
});
