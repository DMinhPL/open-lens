"use client";

/**
 * Daily Monitor KPI cards.
 * - Work snapshot: open work and deadlines, from each ticket's current status.
 * - Today's activity: status events of the selected day, each with a 7-day sparkline ending that day.
 * Every number opens the tickets behind it.
 */
import type { ReactNode } from "react";
import { AlertOctagon, CalendarClock, CalendarPlus, FilePlus2, Hammer, Layers, Play, RotateCcw, Send, Undo2, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DailyReport, DailyReportKpi, DailySevenDay } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { TicketCountButton, type ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { DailySectionHelp } from "./daily-help";
import { toMemberTickets } from "./daily-ticket-table";
import { formatDay } from "./daily-toolbar";

type Tone = "danger" | "warning" | "neutral";

const TONE_STYLE: Record<Tone, { icon: string; value: string }> = {
  danger: { icon: "bg-red-500/10 text-red-600 dark:text-red-300", value: "text-red-700 dark:text-red-300" },
  warning: { icon: "bg-amber-500/10 text-amber-600 dark:text-amber-300", value: "text-amber-700 dark:text-amber-300" },
  neutral: { icon: "bg-muted text-muted-foreground", value: "" },
};

function Tile({
  kpi,
  Icon,
  tone = "neutral",
  note,
  overdue,
  onShowTickets,
  children,
}: Readonly<{
  kpi: DailyReportKpi;
  Icon: LucideIcon;
  tone?: Tone;
  note?: string;
  /** Mark the tickets overdue in the dialog. */
  overdue?: boolean;
  onShowTickets: ShowTickets;
  children?: ReactNode;
}>) {
  const style = TONE_STYLE[kpi.value ? tone : "neutral"];
  return (
    <div className="daily-kpi-tile daily-page__kpi-card flex min-w-0 flex-col gap-1.5 rounded-lg border px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span aria-hidden className={cn("flex size-6 shrink-0 items-center justify-center rounded-md", style.icon)}>
          <Icon className="size-3.5" />
        </span>
        <span className="daily-kpi-tile__label daily-page__kpi-label truncate text-xs text-muted-foreground" title={kpi.label}>
          {kpi.label}
        </span>
      </div>
      <div className="flex items-end justify-between gap-2">
        {kpi.value === null ? (
          <span className="daily-kpi-tile__value daily-page__kpi-value text-2xl font-semibold text-muted-foreground">—</span>
        ) : (
          <TicketCountButton
            tickets={toMemberTickets(kpi.tickets, overdue)}
            onShow={onShowTickets}
            title={kpi.label}
            context={formatDay(kpi.asOf.slice(0, 10))}
            className={cn("daily-kpi-tile__value daily-page__kpi-value text-2xl font-semibold tabular-nums font-number", style.value)}
          >
            {kpi.value}
          </TicketCountButton>
        )}
        {children}
      </div>
      {note ? <span className="daily-kpi-tile__note daily-page__kpi-note truncate text-[11px] text-muted-foreground" title={note}>{note}</span> : null}
    </div>
  );
}

export function DailySnapshotCard({ report, onShowTickets }: Readonly<{ report: DailyReport; onShowTickets: ShowTickets }>) {
  const { kpis } = report;
  return (
    <Card className="daily-snapshot-card">
      <CardHeader className="gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="text-sm">Work snapshot</CardTitle>
          <DailySectionHelp topic="snapshot" />
        </div>
        <CardDescription className="text-xs">
          Open work and deadlines{report.isHistoricalSnapshot ? " — current status, not as it was on that day" : ""}.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Tile kpi={kpis.developmentOverdue} Icon={AlertOctagon} tone="danger" overdue note="Deadline passed, not developed" onShowTickets={onShowTickets} />
        <Tile kpi={kpis.dueToday} Icon={CalendarClock} tone="warning" note="Deadline today" onShowTickets={onShowTickets} />
        <Tile kpi={kpis.dueTomorrow} Icon={CalendarPlus} note="Deadline tomorrow" onShowTickets={onShowTickets} />
        <Tile kpi={kpis.remainingDevelopment} Icon={Hammer} note="Task/Bug/Feedback not developed yet" onShowTickets={onShowTickets} />
        <Tile kpi={kpis.remainingMappedWork} Icon={Layers} note="All types, open to review" onShowTickets={onShowTickets} />
        <Tile kpi={kpis.createdToday} Icon={FilePlus2} note="All types, on this day" onShowTickets={onShowTickets} />
      </CardContent>
    </Card>
  );
}

type ActivityKey = "startedToday" | "devHandoffsToday" | "returnedToday" | "reopenedToday";

const ACTIVITY: { key: ActivityKey; Icon: LucideIcon; tone: Tone; bar: string }[] = [
  { key: "startedToday", Icon: Play, tone: "neutral", bar: "bg-sky-500" },
  { key: "devHandoffsToday", Icon: Send, tone: "neutral", bar: "bg-emerald-500" },
  { key: "returnedToday", Icon: Undo2, tone: "warning", bar: "bg-amber-500" },
  { key: "reopenedToday", Icon: RotateCcw, tone: "danger", bar: "bg-red-500" },
];

/** Seven small bars, oldest first; the last one is the selected day. */
function Sparkline({ days, metric, bar }: Readonly<{ days: DailySevenDay[]; metric: ActivityKey; bar: string }>) {
  if (days.length === 0) return null;
  const largest = Math.max(1, ...days.map((day) => day[metric]));
  return (
    <span
      className="daily-sparkline flex h-7 items-end gap-0.5"
      role="img"
      aria-label={`Last 7 days: ${days.map((day) => day[metric]).join(", ")}`}
    >
      {days.map((day, index) => (
        <span
          key={day.date}
          title={`${formatDay(day.date)}: ${day[metric]}`}
          className={cn("w-1.5 rounded-sm", day[metric] === 0 ? "bg-muted" : bar, index < days.length - 1 && "opacity-45")}
          style={{ height: `${Math.max(12, (day[metric] / largest) * 100)}%` }}
        />
      ))}
    </span>
  );
}

export function DailyActivityCard({
  report,
  historyUnavailable,
  onShowTickets,
}: Readonly<{ report: DailyReport; historyUnavailable: boolean; onShowTickets: ShowTickets }>) {
  return (
    <Card className="daily-activity-card">
      <CardHeader className="gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="text-sm">Activity on {formatDay(report.selectedDate)}</CardTitle>
          <DailySectionHelp topic="activity" />
        </div>
        <CardDescription className="text-xs">Status changes on Tasks, Bugs and Feedback. Bars show the last 7 days.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-2">
        {ACTIVITY.map(({ key, Icon, tone, bar }) => {
          const kpi = report.kpis[key];
          if (historyUnavailable)
            return <Tile key={key} kpi={{ ...kpi, value: null }} Icon={Icon} note="History unavailable" onShowTickets={onShowTickets} />;
          const events = kpi.eventCount ?? 0;
          return (
            <Tile
              key={key}
              kpi={kpi}
              Icon={Icon}
              tone={tone}
              note={events !== (kpi.value ?? 0) ? `${events} events` : undefined}
              onShowTickets={onShowTickets}
            >
              <Sparkline days={report.sevenDay} metric={key} bar={bar} />
            </Tile>
          );
        })}
      </CardContent>
    </Card>
  );
}
