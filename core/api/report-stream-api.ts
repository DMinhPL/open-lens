/**
 * The RTK Query endpoint behind every streamed report (PM overview, Flow, Quality, Daily, Member,
 * Workload). One generic endpoint, keyed by the stream URL, so all reports share the same cache
 * rules and a new report only needs a descriptor (`core/streaming/report-stream.ts`).
 *
 * What RTK Query gives the streams here:
 * - the **final** report is cached per URL + user scope and kept for `KEEP_UNUSED_SECONDS` after
 *   the last page using it unmounts, so coming back shows it instantly;
 * - pages ask for a background restream when the cached copy is older than their descriptor's
 *   `freshForSeconds` (see `useReportStream`), and two components asking for the same report
 *   share one stream;
 * - `invalidateTags(["ReportStream"])` restreams every report on screen.
 *
 * Frames that arrive before the stream finishes are not a query result yet, so they go to
 * `streamProgress` (`core/streaming/stream-progress-slice.ts`) under {@link reportStreamKey}.
 */
import { openLensApi, type ApiQueryError } from "@/core/api/api-slice";
import { readSseStream, StreamError } from "@/core/streaming/read-sse-stream";
import { streamProgressActions } from "@/core/streaming/stream-progress-slice";

/** Unused cached reports are dropped this long after the last subscriber leaves. */
const KEEP_UNUSED_SECONDS = 600;

export interface ReportStreamArg {
  /** Stream route + query string, from a report descriptor. */
  url: string;
  /**
   * Who the report was loaded for (data source, instance, user). Not sent to the server — the
   * session cookie decides that — but part of the cache key, so a cached report never shows up
   * for a different account or after switching between dummy and live data.
   */
  scope: string;
}

/** What the cache holds once a stream finishes: its last frame's report. */
export interface ReportStreamResult {
  data: unknown;
  totalCount: number;
  /** `Date.now()` when the final frame arrived: "as of" time for the cached report. */
  completedAt: number;
}

/**
 * True when a report stream's error only means it was cancelled (page left, query changed), so it
 * must not be shown as a failure. Covers both shapes: RTK Query rejects an aborted request itself
 * with `{ name: "AbortError" }`, and `queryFn` below returns `{ aborted: true }`.
 */
export function isCancelledStreamError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  return ("aborted" in error && error.aborted === true) || ("name" in error && error.name === "AbortError");
}

/** Key for this stream's in-flight progress in `streamProgress`. */
export function reportStreamKey({ url, scope }: ReportStreamArg): string {
  return `${scope} ${url}`;
}

export const reportStreamApi = openLensApi.injectEndpoints({
  endpoints: (build) => ({
    reportStream: build.query<ReportStreamResult, ReportStreamArg>({
      async queryFn(arg, api) {
        const key = reportStreamKey(arg);
        api.dispatch(streamProgressActions.started({ key }));
        try {
          const final = await readSseStream<unknown>(arg.url, {
            signal: api.signal,
            onFrame: (frame) => api.dispatch(streamProgressActions.frameReceived({ key, frame })),
          });
          api.dispatch(streamProgressActions.finished({ key }));
          return { data: { data: final.data, totalCount: final.totalCount, completedAt: Date.now() } };
        } catch (err) {
          if (api.signal.aborted) {
            api.dispatch(streamProgressActions.finished({ key }));
            return { error: { message: "Stream cancelled", aborted: true } satisfies ApiQueryError };
          }
          api.dispatch(streamProgressActions.failed({ key }));
          const status = err instanceof StreamError ? err.status : undefined;
          const message = err instanceof Error ? err.message : "Request failed";
          return { error: { status, message } satisfies ApiQueryError };
        }
      },
      keepUnusedDataFor: KEEP_UNUSED_SECONDS,
      providesTags: ["ReportStream"],
    }),
  }),
});
