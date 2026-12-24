"use client";

/**
 * Flow Analytics → Flow balance: is the team keeping up with incoming work?
 *
 * Each week is a mirrored column: work arriving (newly created + reopened) rises above the axis, work leaving
 * (completed + cancelled) hangs below it, and the pill on top is the week's net change to the
 * unfinished pile. The cumulative chart underneath shows the same story over the whole range:
 * a widening gap between "arrived" and "completed" means the backlog is growing.
 * Every bar segment opens the tickets behind it.
 */
import { useMemo, useRef } from "react";
import { gsap, MOTION_REDUCED, useGSAP } from "@/core/motion/gsap";
import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { FlowWeeklyBucket, MemberTicketRef } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { FlowSectionHelp } from "./flow-help";
import { TicketCountButton, uniqueTickets, type ShowTickets } from "./ticket-count-button";

export type FlowSeriesKind = "inflow" | "reopened" | "outflow" | "cancelled";

/** `eventLabel` heads the ticket dialog's date column: the event that put a ticket in the series. */
export const FLOW_SERIES: Record<FlowSeriesKind, { label: string; color: string; hint: string; eventLabel: string }> = {
  inflow: { label: "Newly Created", color: CHART_COLORS.blue, hint: "Task/Bug created this week", eventLabel: "Created" },
  reopened: { label: "Reopened", color: CHART_COLORS.orange, hint: "Finished work sent back", eventLabel: "Reopened on" },
  outflow: { label: "Completed", color: CHART_COLORS.aqua, hint: "Reached a done status this week", eventLabel: "Completed on" },
  cancelled: { label: "Cancelled", color: CHART_COLORS.slate, hint: "Moved to Cancelled or Rejected", eventLabel: "Cancelled on" },
};

const ARRIVALS: FlowSeriesKind[] = ["inflow", "reopened"];
const DEPARTURES: FlowSeriesKind[] = ["outflow", "cancelled"];
/** Height in px of each half of a column (above and below the axis). */
const HALF_HEIGHT = 88;
/** A non-empty segment is never thinner than this, so 1 ticket stays visible. */
const SEGMENT_MIN_HEIGHT = 3;
/** While its week is hovered or focused, each segment grows to at least this: big enough to click and fit its count. */
const SEGMENT_FOCUS_HEIGHT = 20;
/**
 * Focused heights for one half of a week: every segment reaches SEGMENT_FOCUS_HEIGHT, and if that
 * overflows the half, the taller segments give the room back in proportion. The two segments of a half
 * always fit (2 × 20 < 88).
 */
export function focusHeights(natural: readonly number[]): number[] {
  const target = natural.map((height) => Math.max(height, SEGMENT_FOCUS_HEIGHT));
  const excess = target.reduce((sum, height) => sum + height, 0) - HALF_HEIGHT;
  if (excess <= 0) return target;
  const reducible = target.reduce((sum, height) => sum + (height - SEGMENT_FOCUS_HEIGHT), 0);
  return target.map((height) => (reducible > 0 ? height - (excess * (height - SEGMENT_FOCUS_HEIGHT)) / reducible : height));
}

/** Completion rate (completed ÷ arrived) bands for the verdict. */
const KEEPING_PACE_MIN = 0.9;
const DRAINING_MIN = 1.1;

type Verdict = { label: string; detail: string; tone: string; Icon: typeof TrendingUp };

function verdictFor(arrived: number, completed: number): Verdict | null {
  if (arrived === 0 && completed === 0) return null;
  const rate = arrived === 0 ? Infinity : completed / arrived;
  const detail = arrived === 0 ? "Nothing new arrived" : `Completed ${Math.round(rate * 100)}% of what arrived`;
  if (rate >= DRAINING_MIN)
    return { label: "Reducing backlog", detail, tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", Icon: TrendingDown };
  if (rate >= KEEPING_PACE_MIN)
    return { label: "Keeping pace", detail, tone: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300", Icon: Minus };
  return { label: "Falling behind", detail, tone: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300", Icon: TrendingUp };
}

function weekLabel(bucket: FlowWeeklyBucket): string {
  return new Date(bucket.date).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}

/** The week's change to the unfinished pile, from events: arrivals − completed − cancelled-while-unfinished. */
function weekNet(bucket: FlowWeeklyBucket): number {
  return bucket.inflow + bucket.reopened - bucket.outflow - bucket.cancelledFromUnfinished;
}

function Stat({
  label,
  value,
  color,
  note,
  tickets,
  onShowTickets,
  eventLabel,
}: Readonly<{
  label: string;
  value: string | number;
  color?: string;
  note?: string;
  tickets?: MemberTicketRef[];
  onShowTickets?: ShowTickets;
  eventLabel?: string;
}>) {
  return (
    <div className="flow-balance-card__stat flex min-w-0 flex-col gap-0.5 rounded-md border px-3 py-2">
      <span className="flow-balance-card__stat-label flex items-center gap-1.5 text-xs text-muted-foreground">
        {color ? <span aria-hidden className="size-2 rounded-sm" style={{ backgroundColor: color, opacity: label === "Cancelled" ? 0.55 : 1 }} /> : null}
        {label}
      </span>
      {tickets && onShowTickets ? (
        <TicketCountButton
          tickets={tickets}
          onShow={onShowTickets}
          title={label}
          context="Selected range"
          eventLabel={eventLabel}
          className="flow-balance-card__stat-value self-start text-xl font-semibold tabular-nums"
        >
          {value}
        </TicketCountButton>
      ) : (
        <span className="flow-balance-card__stat-value text-xl font-semibold tabular-nums">{value}</span>
      )}
      {note ? <span className="flow-balance-card__stat-note truncate text-[11px] text-muted-foreground">{note}</span> : null}
    </div>
  );
}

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
          Arrived but not completed: <span className="font-semibold tabular-nums text-foreground">{last.arrived - last.completed}</span> · a widening gap means
          the backlog is growing.
        </span>
      </figcaption>
      <div className="flow-balance-card__cumulative-plot relative h-28 rounded-md border bg-muted/20">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="img" aria-label={`Cumulative arrived ${last.arrived}, completed ${last.completed}`}>
          <polygon points={gap} fill={CHART_COLORS.orange} opacity={0.12} />
          <polyline points={line("arrived")} fill="none" stroke={FLOW_SERIES.inflow.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
          <polyline points={line("completed")} fill="none" stroke={FLOW_SERIES.outflow.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="flow-balance-card__cumulative-max absolute left-2 top-1 text-[10px] tabular-nums text-muted-foreground">{top}</span>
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
  const arrived = totals.inflow + totals.reopened;
  const verdict = verdictFor(arrived, totals.outflow);

  const columnsRef = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope: columnsRef });
  /** Grows (or restores) one week's segments; `data-focused` fades their counts in via CSS. */
  const focusWeek = contextSafe((week: HTMLElement, focused: boolean) => {
    const reduced = window.matchMedia(MOTION_REDUCED).matches;
    week.toggleAttribute("data-focused", focused);
    week.querySelectorAll<HTMLElement>(".flow-balance-card__segment").forEach((segment) => {
      const height = Number(focused ? segment.dataset.focusHeight : segment.dataset.height);
      gsap.to(segment, { height, duration: reduced ? 0 : focused ? 0.28 : 0.2, ease: focused ? "back.out(1.6)" : "power2.out", overwrite: "auto" });
    });
  });
  const scale = Math.max(1, ...weeks.flatMap((bucket) => [bucket.inflow + bucket.reopened, bucket.outflow + bucket.cancelled]));
  const labelEvery = weeks.length > 16 ? 2 : 1;

  /** One half of a week (arrivals or departures): each non-empty segment with its resting and focused height. */
  const halfSegments = (bucket: FlowWeeklyBucket, kinds: FlowSeriesKind[]) => {
    const present = kinds.filter((kind) => bucket[kind] > 0);
    const natural = present.map((kind) => Math.max(SEGMENT_MIN_HEIGHT, (bucket[kind] / scale) * HALF_HEIGHT));
    const focused = focusHeights(natural);
    return present.map((kind, index) => segment(bucket, kind, natural[index], focused[index]));
  };

  const segment = (bucket: FlowWeeklyBucket, kind: FlowSeriesKind, height: number, focusHeight: number) => {
    const count = bucket[kind];
    const series = FLOW_SERIES[kind];
    const extra = kind === "reopened" && bucket.reopenedEvents !== count ? ` (${bucket.reopenedEvents} reopen events)` : "";
    return (
      <button
        key={kind}
        type="button"
        onClick={() => onSelect(bucket, kind)}
        title={`Week of ${weekLabel(bucket)} · ${series.label}: ${count}${extra}`}
        aria-label={`Week of ${weekLabel(bucket)}: ${count} ${series.label.toLowerCase()}${extra}. Show tickets.`}
        data-height={height}
        data-focus-height={focusHeight}
        className={cn(
          "flow-balance-card__segment relative flex w-full shrink-0 items-center justify-center overflow-hidden rounded-none transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          `flow-balance-card__segment--${kind}`,
        )}
        style={{ height: `${height}px`, backgroundColor: series.color, opacity: kind === "cancelled" ? 0.55 : 1 }}
      >
        {/* Shown by the week's hover animation, once the segment is tall enough to read. */}
        <span
          aria-hidden
          // Hidden by default; shown only while its week is hovered or focused.
          className="flow-balance-card__segment-count pointer-events-none text-[10px] font-semibold leading-none text-white tabular-nums opacity-0 transition-opacity duration-150 group-data-focused/week:opacity-100 group-data-focused/week:delay-100 motion-reduce:transition-none"
        >
          {count}
        </span>
      </button>
    );
  };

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
            {verdict ? (
              <Badge variant="outline" className={cn("flow-balance-card__verdict h-auto gap-1.5 px-2.5 py-1 text-xs", verdict.tone)} title={verdict.detail}>
                <verdict.Icon className="size-3.5" aria-hidden />
                <span className="font-semibold">{verdict.label}</span>
                <span className="font-normal opacity-80">· {verdict.detail}</span>
              </Badge>
            ) : null}
            <FlowSectionHelp topic="flowBalance" />
          </div>
        </div>
        <div className="flow-balance-card__stats grid grid-cols-2 gap-2 sm:grid-cols-5">
          {(["inflow", "reopened", "outflow", "cancelled"] as const).map((kind) => {
            // Totals add up the weeks; a ticket in several weeks is listed once.
            const tickets = uniqueTickets(weeks.map((bucket) => bucket.tickets[kind]));
            return (
              <Stat
                key={kind}
                label={FLOW_SERIES[kind].label}
                value={totals[kind]}
                color={FLOW_SERIES[kind].color}
                tickets={tickets}
                onShowTickets={onShowTickets}
                eventLabel={FLOW_SERIES[kind].eventLabel}
                note={tickets.length !== totals[kind] ? `${tickets.length} distinct tickets` : undefined}
              />
            );
          })}
          <Stat label="Net backlog change" value={signed(totals.net)} note={totals.net > 0 ? "Unfinished work grew" : totals.net < 0 ? "Unfinished work shrank" : "No change"} />
        </div>
      </CardHeader>

      <CardContent className="flow-balance-card__content">
        {weeks.length === 0 ? (
          <p className="flow-balance-card__empty rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">No weeks in the selected range.</p>
        ) : (
          <div className="flow-balance-card__chart overflow-x-auto pb-1">
            <div ref={columnsRef} className="flow-balance-card__columns group/columns relative flex min-w-full gap-1.5" style={{ minWidth: `${weeks.length * 30}px` }}>
              {/* The axis between arrivals and departures. */}
              <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-foreground/25" style={{ top: `${22 + HALF_HEIGHT}px` }} />
              {weeks.map((bucket, index) => {
                const net = weekNet(bucket);
                return (
                  <div
                    key={bucket.date}
                    // The whole column is the hover target, so even a 1-ticket segment is easy to reach.
                    onMouseEnter={(event) => focusWeek(event.currentTarget, true)}
                    onMouseLeave={(event) => focusWeek(event.currentTarget, false)}
                    onFocus={(event) => focusWeek(event.currentTarget, true)}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) focusWeek(event.currentTarget, false);
                    }}
                    className={cn(
                      "flow-balance-card__week group/week flex min-w-0 flex-1 flex-col items-center transition-opacity duration-200 group-hover/columns:opacity-40 hover:opacity-100! focus-within:opacity-100!",
                      bucket.partial && "flow-balance-card__week--partial opacity-55",
                    )}
                  >
                    <span
                      className={cn(
                        "flow-balance-card__net mb-1 h-4.5 rounded px-1 text-[10px] font-semibold leading-4.5 tabular-nums",
                        net > 0 ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : net < 0 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "text-muted-foreground",
                      )}
                      title={`Net change to unfinished work: ${signed(net)}`}
                    >
                      {net === 0 ? "0" : signed(net)}
                    </span>
                    {/* Each half is anchored to the axis; only its outer end is rounded. */}
                    <div className="flow-balance-card__arrivals flex w-full max-w-9 flex-col justify-end" style={{ height: `${HALF_HEIGHT}px` }}>
                      <div className="flex flex-col-reverse overflow-hidden rounded-t-[3px]">{halfSegments(bucket, ARRIVALS)}</div>
                    </div>
                    <div className="flow-balance-card__departures flex w-full max-w-9 flex-col justify-start" style={{ height: `${HALF_HEIGHT}px` }}>
                      <div className="flex flex-col overflow-hidden rounded-b-[3px]">{halfSegments(bucket, DEPARTURES)}</div>
                    </div>
                    <span className={cn("flow-balance-card__week-label mt-1.5 whitespace-nowrap text-[10px] text-muted-foreground", index % labelEvery !== 0 && "invisible")}>
                      {weekLabel(bucket)}
                      {bucket.partial ? "*" : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flow-balance-card__legend mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">↑ Arrivals</span>
          {ARRIVALS.map((kind) => (
            <span key={kind} className="inline-flex items-center gap-1.5" title={FLOW_SERIES[kind].hint}>
              <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: FLOW_SERIES[kind].color }} />
              {FLOW_SERIES[kind].label}
            </span>
          ))}
          <span className="ml-2 font-medium text-foreground">↓ Departures</span>
          {DEPARTURES.map((kind) => (
            <span key={kind} className="inline-flex items-center gap-1.5" title={FLOW_SERIES[kind].hint}>
              <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: FLOW_SERIES[kind].color, opacity: kind === "cancelled" ? 0.55 : 1 }} />
              {FLOW_SERIES[kind].label}
            </span>
          ))}
          {weeks.some((bucket) => bucket.partial) ? <span className="ml-auto">* partial week</span> : null}
        </div>

        <CumulativeChart weeks={weeks} />

        <p className="flow-balance-card__footnote mt-3 text-xs text-muted-foreground">
          Completed is resolved completion. Net = newly created + reopened − completed − cancelled while unfinished. Weeks start on Monday.
        </p>
      </CardContent>
    </Card>
  );
}
