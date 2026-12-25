"use client";

/**
 * Quality Analytics → how long Bugs take to fix. The resolved count opens the Bugs; lead time
 * (creation → done) and cycle time (start → done) are drawn as range bars on one shared day scale:
 * solid up to the typical (P50) value, pale up to P85, so the two are easy to compare.
 */
import { useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { QualityMetricSummary, QualityResolvedBugBucket } from "@/core/domain/types";
import { TicketCountButton, uniqueTickets, type ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { LowSampleBadge } from "@/feature/pm/components/low-sample-badge";
import { formatDays } from "@/feature/pm/report-format";
import { QualitySectionHelp } from "./quality-help";

function MetricRow({
  label,
  hint,
  metric,
  color,
  scale,
  excluded,
}: Readonly<{
  label: string;
  hint: string;
  metric: QualityMetricSummary;
  color: string;
  /** Days at the right edge of the track, shared by both rows. */
  scale: number;
  excluded?: number;
}>) {
  const p50 = metric.p50Days;
  const p85 = metric.p85Days;
  return (
    <div className="quality-resolution-card__metric flex flex-col gap-2 rounded-md border px-3 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-col">
          <span className="quality-resolution-card__metric-label text-sm font-medium">{label}</span>
          <span className="quality-resolution-card__metric-hint text-xs text-muted-foreground">{hint}</span>
        </div>
        <div className="quality-resolution-card__metric-values flex items-baseline gap-4 tabular-nums">
          <span className="flex flex-col items-end leading-tight">
            <span className="text-[11px] text-muted-foreground">Typical (P50)</span>
            <span className="text-lg font-semibold font-number">{formatDays(p50)}</span>
          </span>
          <span className="flex flex-col items-end leading-tight">
            <span className="text-[11px] text-muted-foreground">P85</span>
            <span className="text-lg font-semibold font-number text-muted-foreground">{formatDays(p85)}</span>
          </span>
        </div>
      </div>
      <div
        className="quality-resolution-card__track relative h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${label}: typical ${formatDays(p50)}, P85 ${formatDays(p85)}`}
      >
        {p85 !== null ? (
          <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(p85 / scale) * 100}%`, backgroundColor: color, opacity: 0.3 }} />
        ) : null}
        {p50 !== null ? (
          <span className="progress-shimmer absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(p50 / scale, 0.01) * 100}%`, backgroundColor: color }} />
        ) : null}
      </div>
      <div className="quality-resolution-card__metric-foot flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="tabular-nums">
          {metric.n} Bug{metric.n === 1 ? "" : "s"} measured
        </span>
        {metric.lowConfidence && metric.n > 0 ? (
          <LowSampleBadge />
        ) : null}
        {excluded ? <span className="tabular-nums">· {excluded} left out (start not in history)</span> : null}
      </div>
    </div>
  );
}

export function QualityResolutionCard({
  resolvedCount,
  resolvedWeeks,
  lead,
  cycle,
  loading,
  onShowTickets,
}: Readonly<{
  resolvedCount: number | undefined;
  resolvedWeeks: QualityResolvedBugBucket[];
  lead: QualityMetricSummary | undefined;
  cycle: QualityMetricSummary | undefined;
  loading?: boolean;
  onShowTickets: ShowTickets;
}>) {
  const resolvedTickets = useMemo(() => uniqueTickets(resolvedWeeks.map((week) => week.tickets)), [resolvedWeeks]);
  const scale = Math.max(1, lead?.p85Days ?? 0, cycle?.p85Days ?? 0, lead?.p50Days ?? 0, cycle?.p50Days ?? 0);

  return (
    <Card className="quality-resolution-card quality-page__resolved-card">
      <CardHeader className="quality-resolution-card__header gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="quality-resolution-card__title text-sm">Bug resolution time</CardTitle>
          <QualitySectionHelp topic="resolution" />
        </div>
        <CardDescription className="quality-resolution-card__description text-xs">How long a Bug takes to fix, for the Bugs resolved in this range.</CardDescription>
      </CardHeader>
      <CardContent className="quality-resolution-card__content flex flex-col gap-3">
        <div className="quality-resolution-card__resolved flex items-baseline gap-2">
          {resolvedCount === undefined ? (
            loading ? (
              <Skeleton className="quality-resolution-card__count-skeleton h-9 w-14" />
            ) : (
              <span className="text-3xl font-semibold text-muted-foreground">—</span>
            )
          ) : (
            <TicketCountButton
              tickets={resolvedTickets}
              onShow={onShowTickets}
              title="Bugs resolved"
              context="Selected range"
              eventLabel="Resolved on"
              className="quality-resolution-card__resolved-count text-3xl font-semibold tabular-nums font-number"
            >
              {resolvedCount}
            </TicketCountButton>
          )}
          <span className="text-sm text-muted-foreground">Bugs resolved</span>
        </div>
        {lead && cycle ? (
          <>
            <MetricRow label="Lead time" hint="Reported → resolved: what the reporter waits" metric={lead} color={CHART_COLORS.blue} scale={scale} />
            <MetricRow
              label="Cycle time"
              hint="Started → resolved: the fix itself"
              metric={cycle}
              color={CHART_COLORS.aqua}
              scale={scale}
              excluded={cycle.excludedStartNotObserved}
            />
            <p className="quality-resolution-card__legend flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2 w-4 rounded-sm bg-foreground/70" /> up to typical
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2 w-4 rounded-sm bg-foreground/20" /> up to P85
              </span>
              <span className="ml-auto tabular-nums">scale 0 – {formatDays(scale)}</span>
            </p>
          </>
        ) : (
          <div className="space-y-2" aria-label="Loading">
            {[0, 1].map((index) => (
              <div key={index} className="h-24 animate-pulse rounded-md bg-muted/50" />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
