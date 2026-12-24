"use client";

/**
 * The one hook every streamed report page uses (through a thin feature wrapper such as
 * `useFlowReportStream`). It combines two sources into the state pages already know:
 *
 * - the cached **final** report from RTK Query (`core/api/report-stream-api.ts`), and
 * - the **in-flight** progress from `streamProgress` (`./stream-progress-slice.ts`).
 *
 * Behaviour:
 * - First visit: the report fills in progressively as frames arrive, as before.
 * - Coming back: the cached report shows at once. If it is older than the descriptor's
 *   `freshForSeconds`, it stays on screen while a new stream runs in the background
 *   (`isComplete` is false, so `StreamStatus` shows "Updating"), then the new one replaces it.
 * - Leaving the page or changing the query cancels a stream that is still running.
 * - Pass `null` as the query to skip (like RTK Query's `skipToken`). Nothing streams until the
 *   connection settings are known, so the cache can be scoped to the current user.
 */
import { useEffect, useMemo } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import {
  isCancelledStreamError,
  reportStreamApi,
  reportStreamKey,
  type ReportStreamArg,
} from "@/core/api/report-stream-api";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { useAppDispatch, useAppSelector } from "@/core/store/hooks";
import type { ReportStreamDescriptor } from "./report-stream";
import { selectStreamProgress } from "./stream-progress-slice";

export interface ReportStreamState<TData> {
  /** Final report, or the provisional one while the first stream is still running. */
  report: TData | null;
  receivedCount: number;
  totalCount: number;
  /** True when `report` is final and no newer stream is running. */
  isComplete: boolean;
  /** True while streaming with nothing to show yet. */
  isLoading: boolean;
  error: string | null;
  /** When the shown final report finished streaming (`Date.now()`), or null if none yet. */
  lastUpdated: number | null;
  /** Restreams the report now, keeping the current one on screen until the new one is done. */
  refresh: () => void;
}

/**
 * Who the cached reports belong to: data source + instance + signed-in user. `null` until the
 * settings (and, for a live account, the user) are loaded, so nothing is cached under a
 * half-known scope and then streamed again.
 */
function useStreamScope(): string | null {
  const { settings } = useOpSettings();
  const userId = useAppSelector((state) => state.user.info?.id ?? null);
  const userStatus = useAppSelector((state) => state.user.infoStatus);
  if (!settings) return null;
  if (userStatus === "idle" || userStatus === "loading") return null;
  const source = settings.useDummyData ? "dummy" : (settings.instanceUrl ?? "no-instance");
  return `${source}|user:${userId ?? "unknown"}`;
}

export function useReportStream<TData, TQuery>(
  descriptor: ReportStreamDescriptor<TData, TQuery>,
  query: TQuery | null,
): ReportStreamState<TData> {
  const dispatch = useAppDispatch();
  const scope = useStreamScope();
  const url = query === null ? null : descriptor.url(query);
  // Memoised on its parts: a new object every render would look like a new query to the effects below.
  const arg = useMemo<ReportStreamArg | null>(
    () => (url === null || scope === null ? null : { url, scope }),
    [url, scope],
  );

  const result = reportStreamApi.useReportStreamQuery(arg ?? skipToken, {
    refetchOnMountOrArgChange: descriptor.freshForSeconds,
  });
  const progress = useAppSelector((state) => selectStreamProgress(state, arg ? reportStreamKey(arg) : null));

  // Cancel a still-running stream when the page leaves or the query changes; a finished one is untouched.
  useEffect(() => {
    if (!arg) return;
    return () => {
      dispatch(reportStreamApi.util.getRunningQueryThunk("reportStream", arg))?.abort();
    };
  }, [dispatch, arg]);

  // A stream cancelled by the cleanup above while this page still wants it (React Strict Mode
  // mounts effects twice in development) is started again instead of leaving the page empty.
  const { refetch } = result;
  const cancelled = isCancelledStreamError(result.error);
  const wasAborted = Boolean(arg) && cancelled;
  useEffect(() => {
    if (wasAborted) void refetch();
  }, [wasAborted, refetch]);

  // `currentData`, not `data`: never show the previous query's report while a new query loads.
  const cached = result.currentData;
  const streaming = result.isFetching;
  const report = ((cached?.data ?? progress?.partial ?? null) as TData | null);

  return {
    report,
    receivedCount: streaming ? (progress?.receivedCount ?? 0) : (cached?.totalCount ?? progress?.receivedCount ?? 0),
    totalCount: streaming ? (progress?.totalCount ?? 0) : (cached?.totalCount ?? progress?.totalCount ?? 0),
    isComplete: Boolean(cached) && !streaming,
    isLoading: streaming && report === null,
    error: result.error && !cancelled ? ((result.error as { message?: string }).message ?? "Request failed") : null,
    lastUpdated: cached?.completedAt ?? null,
    refresh: () => {
      if (arg) void refetch();
    },
  };
}
