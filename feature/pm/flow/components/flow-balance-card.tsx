"use client";

/**
 * Flow Analytics → Flow balance: is the team keeping up with incoming work?
 *
 * Each week is a mirrored column (MirroredWeekChart): work arriving (newly created + reopened) rises
 * above the axis, work leaving (completed + cancelled) hangs below it, and the pill on top is the
 * week's net change to the unfinished pile. The cumulative chart underneath shows the same story
 * over the whole range: a widening gap between "arrived" and "completed" means the backlog is growing.
 * Every bar segment opens the tickets behind it.
 */
import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { FlowWeeklyBucket } from "@/core/domain/types";
import { MirroredWeekChart, type MirroredWeek } from "@/feature/pm/components/mirrored-week-chart";
import { PaceVerdictBadge, paceVerdict, type PaceWording } from "@/feature/pm/components/pace-verdict";
import { StatTile } from "@/feature/pm/components/stat-tile";
import { signed } from "@/feature/pm/report-format";
import { uniqueTickets, type ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { FlowSectionHelp } from "./flow-help";

export type FlowSeriesKind = "inflow" | "reopened" | "outflow" | "cancelled";

/** `eventLabel` heads the ticket dialog's date column: the event that put a ticket in the series. */
export const FLOW_SERIES: Record<FlowSeriesKind, { label: string; color: string; hint: string; eventLabel: string; dim?: boolean }> = {
  inflow: { label: "Newly Created", color: CHART_COLORS.blue, hint: "Task/Bug/Feedback created this week", eventLabel: "Created" },
  reopened: { label: "Reopened", color: CHART_COLORS.orange, hint: "Finished work sent back", eventLabel: "Reopened on" },
  outflow: { label: "Completed", color: CHART_COLORS.aqua, hint: "Reached a done status this week", eventLabel: "Completed on" },
  cancelled: { label: "Cancelled", color: CHART_COLORS.slate, hint: "Moved to Cancelled or Rejected", eventLabel: "Cancelled on", dim: true },
};

const FLOW_PACE_WORDING: PaceWording = {
  reducing: "Reducing backlog",
  nothingArrived: "Nothing new arrived",
  rate: (rate) => `Completed ${rate}% of what arrived`,
};

const ARRIVALS: FlowSeriesKind[] = ["inflow", "reopened"];
const DEPARTURES: FlowSeriesKind[] = ["outflow", "cancelled"];

/** The week's change to the unfinished pile, from events: arrivals − completed − cancelled-while-unfinished. */
function weekNet(bucket: FlowWeeklyBucket): number {
  return bucket.inflow + bucket.reopened - bucket.outflow - bucket.cancelledFromUnfinished;
}

function toMirroredWeek(bucket: FlowWeeklyBucket): MirroredWeek {
  const segment = (kind: FlowSeriesKind) => ({
    key: kind,
    label: FLOW_SERIES[kind].label,
    count: bucket[kind],
    color: FLOW_SERIES[kind].color,
    dim: FLOW_SERIES[kind].dim,
    detail: kind === "reopened" && bucket.reopenedEvents !== bucket.reopened ? `${bucket.reopenedEvents} reopen events` : undefined,
  });
  const net = weekNet(bucket);
  return {
    key: bucket.date,
    date: bucket.date,
    partial: bucket.partial,
    top: ARRIVALS.map(segment),
    bottom: DEPARTURES.map(segment),
    pill: { text: net === 0 ? "0" : signed(net), tone: net > 0 ? "up" : net < 0 ? "down" : "flat", title: `Net change to unfinished work: ${signed(net)}` },
  };
}

const legendFor = (kinds: FlowSeriesKind[]) =>
  kinds.map((kind) => ({ label: FLOW_SERIES[kind].label, color: FLOW_SERIES[kind].color, hint: FLOW_SERIES[kind].hint, dim: FLOW_SERIES[kind].dim }));

function CumulativeChart({ weeks }: Readonly<{ weeks: FlowWeeklyBucket[] }>) {
  const points = useMemo(
    () =>
      weeks.reduce<{ arrived: number; completed: number }[]>((running, bucket) => {
        const previous = running.at(-1) ?? { arrived: 0, completed: 0 };
        return [...running, { arrived: previous.arrived + bucket.inflow + bucket.reopened, completed: previous.completed + bucket.outflow }];
      }, []),
    [weeks],
  );
  if (points.length < 2) return null;
  const top = Math.max(1, ...points.map((point) => Math.max(point.arrived, point.completed)));
  const x = (index: number) => (index / (points.length - 1)) * 100;
  const y = (value: number) => 100 - (value / top) * 92;
  const line = (key: "arrived" | "completed") => points.map((point, index) => `${x(index)},${y(point[key])}`).join(" ");
  // The gap between the two lines is the work that arrived but was not completed.
  const gap = `${line("arrived")} ${points
    .map((point, index) => `${x(index)},${y(point.completed)}`)
    .reverse()
    .join(" ")}`;
  const last = points.at(-1)!;
  return (
    <figure className="flow-balance-card__cumulative mt-5">
      <figcaption className="flow-balance-card__cumulative-caption mb-2 flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="font-medium">Cumulative arrived vs completed</span>
        <span className="text-muted-foreground">
          Arrived but not completed: <span className="font-semibold tabular-nums font-number text-foreground">{last.arrived - last.completed}</span> · a widening gap means
          the backlog is growing.
        </span>
      </figcaption>
      <div className="flow-balance-card__cumulative-plot relative h-28 rounded-md border bg-muted/20">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="img" aria-label={`Cumulative arrived ${last.arrived}, completed ${last.completed}`}>
          <polygon points={gap} fill={CHART_COLORS.orange} opacity={0.12} />
          <polyline points={line("arrived")} fill="none" stroke={FLOW_SERIES.inflow.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          <polyline points={line("completed")} fill="none" stroke={FLOW_SERIES.outflow.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="flow-balance-card__cumulative-max absolute left-2 top-1 text-[10px] tabular-nums font-number text-muted-foreground">{top}</span>
      </div>
      <div className="flow-balance-card__cumulative-legend mt-1.5 flex gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ backgroundColor: FLOW_SERIES.inflow.color }} /> Arrived (newly created + reopened) {last.arrived}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ backgroundColor: FLOW_SERIES.outflow.color }} /> Completed {last.completed}
        </span>
      </div>
    </figure>
  );
}

export function FlowBalanceCard({
  weeks,
  onSelect,
  onShowTickets,
}: Readonly<{
  weeks: FlowWeeklyBucket[];
  onSelect: (bucket: FlowWeeklyBucket, kind: FlowSeriesKind) => void;
  /** Opens the tickets behind a range total. */
  onShowTickets: ShowTickets;
}>) {
  const totals = useMemo(() => {
    const sum = (kind: FlowSeriesKind) => weeks.reduce((total, bucket) => total + bucket[kind], 0);
    return {
      inflow: sum("inflow"),
      reopened: sum("reopened"),
      outflow: sum("outflow"),
      cancelled: sum("cancelled"),
      net: weeks.reduce((total, bucket) => total + weekNet(bucket), 0),
    };
  }, [weeks]);
  const verdict = paceVerdict(totals.inflow + totals.reopened, totals.outflow, FLOW_PACE_WORDING);
  const mirroredWeeks = useMemo(() => weeks.map(toMirroredWeek), [weeks]);

  return (
    <Card className="flow-balance-card flow-page__weekly-card">
      <CardHeader className="flow-balance-card__header gap-3">
        <div className="flow-balance-card__heading flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flow-balance-card__title text-sm">Flow balance — arrivals vs departures</CardTitle>
            <CardDescription className="flow-balance-card__description text-xs">
              Is the team keeping up? Work arriving rises above the line, work leaving hangs below it. Select a bar to see its tickets.
            </CardDescription>
          </div>
          <div className="flow-balance-card__meta flex items-center gap-1">
            {verdict ? <PaceVerdictBadge verdict={verdict} className="flow-balance-card__verdict" /> : null}
            <FlowSectionHelp topic="flowBalance" />
          </div>
        </div>
        <div className="flow-balance-card__stats grid grid-cols-2 gap-2 sm:grid-cols-5">
          {(["inflow", "reopened", "outflow", "cancelled"] as const).map((kind) => {
            // Totals add up the weeks; a ticket in several weeks is listed once.
            const tickets = uniqueTickets(weeks.map((bucket) => bucket.tickets[kind]));
            return (
              <StatTile
                key={kind}
                label={FLOW_SERIES[kind].label}
                value={totals[kind]}
                color={FLOW_SERIES[kind].color}
                dim={FLOW_SERIES[kind].dim}
                tickets={tickets}
                onShowTickets={onShowTickets}
                eventLabel={FLOW_SERIES[kind].eventLabel}
                note={tickets.length !== totals[kind] ? `${tickets.length} distinct tickets` : undefined}
              />
            );
          })}
          <StatTile label="Net backlog change" value={signed(totals.net)} note={totals.net > 0 ? "Unfinished work grew" : totals.net < 0 ? "Unfinished work shrank" : "No change"} />
        </div>
      </CardHeader>

      <CardContent className="flow-balance-card__content">
        <MirroredWeekChart
          weeks={mirroredWeeks}
          onSelect={(weekKey, kind) => {
            const bucket = weeks.find((candidate) => candidate.date === weekKey);
            if (bucket) onSelect(bucket, kind as FlowSeriesKind);
          }}
          topCaption="↑ Arrivals"
          bottomCaption="↓ Departures"
          topLegend={legendFor(ARRIVALS)}
          bottomLegend={legendFor(DEPARTURES)}
        />

        <CumulativeChart weeks={weeks} />

        <p className="flow-balance-card__footnote mt-3 text-xs text-muted-foreground">
          Completed is resolved completion. Net = newly created + reopened − completed − cancelled while unfinished. Weeks start on Monday.
        </p>
      </CardContent>
    </Card>
  );
}
