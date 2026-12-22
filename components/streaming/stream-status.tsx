"use client";

import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";

export interface StreamStatusProps {
  pageClassName: string;
  rangeLabel?: string;
  report: unknown;
  receivedCount: number;
  totalCount: number;
  isComplete: boolean;
  isLoading: boolean;
  error: string | null;
  loadingLabel?: string;
  updatingLabel?: string;
  initialErrorLabel?: string;
  refreshErrorLabel?: string;
  errorClassName?: string;
}

/** Shared loading, progress, partial-data, and stream-error presentation for PM reports. */
export function StreamStatus({ pageClassName, rangeLabel, report, receivedCount, totalCount, isComplete, isLoading, error, loadingLabel = "Loading report", updatingLabel = "Updating report", initialErrorLabel = "Failed to load data", refreshErrorLabel = "Refresh failed; showing partial/cached report", errorClassName }: StreamStatusProps) {
  const loading = !report && isLoading;
  const streaming = Boolean(report) && !isComplete && !error;
  const statusActive = loading || streaming;
  const [isStatusVisible, setIsStatusVisible] = useState(statusActive);
  useEffect(() => {
    if (statusActive) {
      const timeoutId = window.setTimeout(() => setIsStatusVisible(true), 0);
      return () => window.clearTimeout(timeoutId);
    }
    if (!isStatusVisible) return;
    const timeoutId = window.setTimeout(() => setIsStatusVisible(false), 200);
    return () => window.clearTimeout(timeoutId);
  }, [isStatusVisible, statusActive]);
  const errorBaseClass = errorClassName ?? pageClassName.replace(/__status$/, "__");
  const statusClass = `${pageClassName} fixed right-0 top-20 z-50 flex max-w-sm items-center gap-3 rounded-bl-2xl rounded-tl-2xl border border-primary/30 bg-background px-4 py-3 text-sm font-medium text-foreground shadow-lg ${statusActive ? "animate-in slide-in-from-right-5 fade-in-0 duration-200" : "animate-out slide-out-to-right-5 fade-out-0 duration-200"}`;
  return <>
    {loading ? <div role="status" aria-live="polite" aria-atomic="true" className={statusClass}><LoaderCircle className={`${pageClassName}-icon size-4 animate-spin`} aria-hidden="true" />{loadingLabel}{rangeLabel ? ` for ${rangeLabel}` : ""}…</div> : streaming || isStatusVisible ? <div role="status" aria-live="polite" aria-atomic="true" className={statusClass}><LoaderCircle className={`${pageClassName}-icon size-5 shrink-0 animate-spin text-primary`} aria-hidden="true" /><div className={`${pageClassName}-content`}><span className={`${pageClassName}-title shrink-0`}>{updatingLabel}</span><p className={`${pageClassName}-progress`}>Loading… {receivedCount.toLocaleString()} {totalCount > 0 ? ` of ${totalCount.toLocaleString()}` : ""} work packages</p></div></div> : null}
    {error && !report ? <p className={`${errorBaseClass}error ${errorBaseClass}error--initial text-sm text-destructive`}>{initialErrorLabel}: {error}</p> : null}
    {error && report ? <p className={`${errorBaseClass}error ${errorBaseClass}error--refresh text-sm text-destructive`}>{refreshErrorLabel}: {error}</p> : null}
  </>;
}
