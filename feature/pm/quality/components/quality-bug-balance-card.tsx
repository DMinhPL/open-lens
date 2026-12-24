"use client";

/**
 * Quality Analytics → Bugs created vs resolved, week by week. Bugs created rise above the axis,
 * Bugs resolved hang below it (MirroredWeekChart), and each week's pill is created − resolved.
 * Every bar and total opens the Bugs behind it.
 */
import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { MemberTicketRef, QualityBugInflowBucket, QualityResolvedBugBucket } from "@/core/domain/types";
import { MirroredWeekChart, type MirroredWeek } from "@/feature/pm/components/mirrored-week-chart";
import { PaceVerdictBadge, paceVerdict, type PaceWording } from "@/feature/pm/components/pace-verdict";
import { StatTile } from "@/feature/pm/components/stat-tile";
import { signed } from "@/feature/pm/report-format";
import { uniqueTickets, type ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { QualitySectionHelp } from "./quality-help";

export type BugSeriesKind = "created" | "resolved";

/** `eventLabel` heads the ticket dialog's date column. */
export const BUG_SERIES: Record<BugSeriesKind, { label: string; color: string; hint: string; eventLabel: string }> = {
  created: { label: "Bugs created", color: CHART_COLORS.red, hint: "Bug created this week", eventLabel: "Created" },
  resolved: { label: "Bugs resolved", color: CHART_COLORS.aqua, hint: "Bug reached a done status this week", eventLabel: "Resolved on" },
};

const BUG_PACE_WORDING: PaceWording = {
  reducing: "Reducing Bug backlog",
  nothingArrived: "No new Bugs",
  rate: (rate) => `Resolved ${rate}% as many as were created`,
};

/** One week of the chart; the resolved buckets share the created buckets' week boundaries. */
type BugWeek = { date: string; label: string; partial: boolean; created: MemberTicketRef[]; resolved: MemberTicketRef[] };

function toWeeks(created: QualityBugInflowBucket[], resolved: QualityResolvedBugBucket[]): BugWeek[] {
  const resolvedByDate = new Map(resolved.map((bucket) => [bucket.date, bucket.tickets]));
  return created.map((bucket) => ({
    date: bucket.date,
    label: bucket.label,
    partial: bucket.partial,
    created: bucket.tickets,
    resolved: resolvedByDate.get(bucket.date) ?? [],
  }));
}

function toMirroredWeek(week: BugWeek): MirroredWeek {
  const segment = (kind: BugSeriesKind) => ({ key: kind, label: BUG_SERIES[kind].label, count: week[kind].length, color: BUG_SERIES[kind].color });
  const net = week.created.length - week.resolved.length;
  return {
    key: week.date,
    date: week.date,
    partial: week.partial,
    top: [segment("created")],
    bottom: [segment("resolved")],
    pill: { text: signed(net), tone: net > 0 ? "up" : net < 0 ? "down" : "flat", title: `Created − resolved: ${signed(net)}` },
  };
}

export function QualityBugBalanceCard({
  created,
  resolved,
  loading,
  onShowTickets,
}: Readonly<{
  created: QualityBugInflowBucket[];
  resolved: QualityResolvedBugBucket[];
  loading?: boolean;
  onShowTickets: ShowTickets;
}>) {
  const weeks = useMemo(() => toWeeks(created, resolved), [created, resolved]);
  const mirroredWeeks = useMemo(() => weeks.map(toMirroredWeek), [weeks]);
  const createdTickets = useMemo(() => uniqueTickets(weeks.map((week) => week.created)), [weeks]);
  const resolvedTickets = useMemo(() => uniqueTickets(weeks.map((week) => week.resolved)), [weeks]);
  const createdCount = weeks.reduce((sum, week) => sum + week.created.length, 0);
  const resolvedCount = weeks.reduce((sum, week) => sum + week.resolved.length, 0);
  const net = createdCount - resolvedCount;
  const verdict = paceVerdict(createdCount, resolvedCount, BUG_PACE_WORDING);

  return (
    <Card className="quality-bug-balance-card quality-page__inflow-card">
      <CardHeader className="quality-bug-balance-card__header gap-3">
        <div className="quality-bug-balance-card__heading flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="quality-bug-balance-card__title text-sm">Bugs created vs resolved</CardTitle>
            <CardDescription className="quality-bug-balance-card__description text-xs">
              Are Bugs fixed as fast as they are reported? New Bugs rise above the line, resolved Bugs hang below it. Select a bar to see its Bugs.
            </CardDescription>
          </div>
          <div className="quality-bug-balance-card__meta flex items-center gap-1">
            {verdict ? <PaceVerdictBadge verdict={verdict} className="quality-bug-balance-card__verdict" /> : null}
            <QualitySectionHelp topic="bugBalance" />
          </div>
        </div>
        <div className="quality-bug-balance-card__stats grid grid-cols-3 gap-2">
          <StatTile
            label={BUG_SERIES.created.label}
            value={createdCount}
            color={BUG_SERIES.created.color}
            tickets={createdTickets}
            onShowTickets={onShowTickets}
            eventLabel={BUG_SERIES.created.eventLabel}
          />
          <StatTile
            label={BUG_SERIES.resolved.label}
            value={resolvedCount}
            color={BUG_SERIES.resolved.color}
            tickets={resolvedTickets}
            onShowTickets={onShowTickets}
            eventLabel={BUG_SERIES.resolved.eventLabel}
          />
          <StatTile label="Net" value={signed(net)} note={net > 0 ? "More reported than fixed" : net < 0 ? "More fixed than reported" : "Balanced"} />
        </div>
      </CardHeader>

      <CardContent className="quality-bug-balance-card__content">
        {loading && weeks.length === 0 ? (
          <div className="quality-bug-balance-card__loading h-56 animate-pulse rounded-md bg-muted/50" aria-label="Loading" />
        ) : weeks.length === 0 ? (
          <p className="quality-bug-balance-card__empty rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">No Bug data in this range.</p>
        ) : (
          <MirroredWeekChart
            weeks={mirroredWeeks}
            onSelect={(weekKey, kind) => {
              const week = weeks.find((candidate) => candidate.date === weekKey);
              if (!week) return;
              const series = BUG_SERIES[kind as BugSeriesKind];
              onShowTickets(`Week of ${week.label}`, series.label, week[kind as BugSeriesKind], series.eventLabel);
            }}
            topCaption="↑ Reported"
            bottomCaption="↓ Fixed"
            topLegend={[BUG_SERIES.created]}
            bottomLegend={[BUG_SERIES.resolved]}
          />
        )}
      </CardContent>
    </Card>
  );
}
