"use client";

/**
 * Daily Monitor history cards.
 * - Last 7 days: a heat grid (rows = metrics, columns = days); a day heading opens that day.
 * - Movements: the selected day's status / assignee / deadline changes as a timeline, filterable by kind.
 */
import { useMemo, useState } from "react";
import { ArrowRight, CalendarClock, GitCommitHorizontal, UserRound, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DailyTimelineEvent, DailyTimelineKind } from "@/core/domain/daily-events";
import type { DailySevenDay } from "@/core/domain/types";
import { TicketLink, useTicketUrl } from "@/feature/pm/components/ticket-link";
import { cn } from "@/core/utils";
import { DailySectionHelp } from "./daily-help";

type SevenDayMetric = Exclude<keyof DailySevenDay, "date">;

const SEVEN_DAY_ROWS: { key: SevenDayMetric; label: string; rgb: string }[] = [
  { key: "startedToday", label: "Started", rgb: "14 165 233" },
  { key: "devHandoffsToday", label: "Dev handoffs", rgb: "16 185 129" },
  { key: "returnedToday", label: "Returned", rgb: "245 158 11" },
  { key: "reopenedToday", label: "Reopened", rgb: "239 68 68" },
  { key: "newlyOverdue", label: "Newly overdue", rgb: "239 68 68" },
  { key: "noStatusMovement", label: "No movement", rgb: "245 158 11" },
];

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function DailySevenDayCard({
  days,
  selectedDate,
  historyUnavailable,
  onSelectDay,
  className,
}: Readonly<{ days: DailySevenDay[]; selectedDate: string; historyUnavailable: boolean; onSelectDay: (date: string) => void; className?: string }>) {
  return (
    <Card className={cn("daily-seven-day-card daily-page__seven-day-card", className)}>
      <CardHeader className="gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="text-sm">Last 7 days</CardTitle>
          <DailySectionHelp topic="sevenDay" />
        </div>
        <CardDescription className="text-xs">Darker = more on that day. Select a day to open it.</CardDescription>
      </CardHeader>
      <CardContent>
        {historyUnavailable || days.length === 0 ? (
          <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">Needs status history, which is unavailable.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="daily-seven-day-card__grid w-full border-separate border-spacing-1 text-xs">
              <thead>
                <tr>
                  <th className="w-28" />
                  {days.map((day) => {
                    const date = new Date(`${day.date}T00:00:00Z`);
                    const selected = day.date === selectedDate;
                    return (
                      <th key={day.date} className="font-normal">
                        <button
                          type="button"
                          onClick={() => onSelectDay(day.date)}
                          aria-current={selected ? "date" : undefined}
                          className={cn(
                            "daily-page__day-link flex w-full flex-col items-center rounded-md px-1 py-1 leading-tight transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                            selected ? "bg-primary/10 font-semibold text-foreground" : "text-muted-foreground",
                          )}
                        >
                          <span>{WEEKDAY.format(date)}</span>
                          <span className="tabular-nums">{DAY_MONTH.format(date)}</span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {SEVEN_DAY_ROWS.map((row) => {
                  const largest = Math.max(1, ...days.map((day) => day[row.key]));
                  return (
                    <tr key={row.key}>
                      <th scope="row" className="whitespace-nowrap pr-2 text-left font-normal text-muted-foreground">
                        {row.label}
                      </th>
                      {days.map((day) => {
                        const value = day[row.key];
                        const strength = value === 0 ? 0 : 0.15 + (value / largest) * 0.6;
                        return (
                          <td
                            key={day.date}
                            title={`${row.label}: ${value}`}
                            className={cn(
                              "h-8 rounded-md text-center tabular-nums font-number",
                              value === 0 ? "bg-muted/40 text-muted-foreground/60" : "font-medium text-foreground",
                              day.date === selectedDate && "ring-1 ring-primary/40",
                            )}
                            style={value === 0 ? undefined : { backgroundColor: `rgb(${row.rgb} / ${strength})` }}
                          >
                            {value}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const KIND_INFO: Record<DailyTimelineKind, { label: string; Icon: LucideIcon; dot: string }> = {
  status: { label: "Status", Icon: GitCommitHorizontal, dot: "bg-sky-500" },
  assignee: { label: "Assignee", Icon: UserRound, dot: "bg-violet-500" },
  deadline: { label: "Deadline", Icon: CalendarClock, dot: "bg-amber-500" },
};

const TIME_FORMATTER = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
const INITIAL_LIMIT = 50;

function Value({ value }: Readonly<{ value: string | null }>) {
  return value ? (
    <span className="max-w-44 truncate rounded bg-muted px-1.5 py-0.5 text-xs" title={value}>
      {value}
    </span>
  ) : (
    <span className="text-xs italic text-muted-foreground">empty</span>
  );
}

export function DailyMovementsCard({
  events,
  subjects,
  historyUnavailable,
}: Readonly<{ events: DailyTimelineEvent[]; subjects: ReadonlyMap<number, string>; historyUnavailable: boolean }>) {
  const ticketUrl = useTicketUrl();
  const [kind, setKind] = useState<DailyTimelineKind | "all">("all");
  const [showAll, setShowAll] = useState(false);
  const counts = useMemo(() => {
    const result: Record<DailyTimelineKind, number> = { status: 0, assignee: 0, deadline: 0 };
    for (const event of events) result[event.kind] += 1;
    return result;
  }, [events]);
  const filtered = kind === "all" ? events : events.filter((event) => event.kind === kind);
  const shown = showAll ? filtered : filtered.slice(0, INITIAL_LIMIT);

  return (
    <Card className="daily-movements-card daily-page__timeline-card">
      <CardHeader className="gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="text-sm">
            Movements <span className="font-normal text-muted-foreground">({events.length})</span>
          </CardTitle>
          <DailySectionHelp topic="movements" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter movements">
          {([{ key: "all" as const, label: "All", count: events.length, dot: null }, ...(Object.keys(KIND_INFO) as DailyTimelineKind[]).map((key) => ({ key, label: KIND_INFO[key].label, count: counts[key], dot: KIND_INFO[key].dot }))]).map(
            (chip) => (
              <button
                key={chip.key}
                type="button"
                aria-pressed={kind === chip.key}
                onClick={() => setKind(chip.key)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  kind === chip.key ? "border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {chip.dot ? <span aria-hidden className={cn("size-2 rounded-full", chip.dot)} /> : null}
                {chip.label}
                <span className="tabular-nums font-number opacity-70">{chip.count}</span>
              </button>
            ),
          )}
        </div>
      </CardHeader>
      <CardContent>
        {historyUnavailable ? (
          <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">Needs status history, which is unavailable.</p>
        ) : filtered.length === 0 ? (
          <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">Nothing moved on this day.</p>
        ) : (
          <>
            <ol className="daily-movements-card__list timeline__list relative max-h-[28rem] overflow-y-auto pr-1">
              {shown.map((event) => {
                const info = KIND_INFO[event.kind];
                const url = ticketUrl(event.ticketId);
                const subject = subjects.get(event.ticketId);
                return (
                  <li
                    key={`${event.ticketId}:${event.activityId}:${event.version}:${event.kind}`}
                    className="timeline__event grid grid-cols-[3rem_1rem_minmax(0,1fr)] gap-x-2 py-1.5"
                  >
                    <time className="pt-0.5 text-right text-xs tabular-nums text-muted-foreground" dateTime={event.at}>
                      {TIME_FORMATTER.format(new Date(event.at))}
                    </time>
                    <span className="relative flex justify-center" aria-hidden>
                      <span className="absolute inset-y-[-0.375rem] w-px bg-border" />
                      <span className={cn("relative mt-1.5 size-2 rounded-full ring-2 ring-card", info.dot)} />
                    </span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <TicketLink id={event.ticketId} subject={subject} href={url} className="text-sm hover:text-primary" />
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <info.Icon className="size-3.5" aria-hidden />
                        <span>{info.label}</span>
                        <Value value={event.from} />
                        <ArrowRight className="size-3" aria-hidden />
                        <Value value={event.to} />
                        <span className="truncate">
                          · owner {event.owner}
                          {event.actor.state === "known" ? ` · by ${event.actor.name}` : ""}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            {filtered.length > INITIAL_LIMIT ? (
              <button type="button" onClick={() => setShowAll((value) => !value)} className="mt-2 text-xs text-muted-foreground underline-offset-4 hover:text-primary hover:underline">
                {showAll ? "Show fewer" : `Show all ${filtered.length} movements`}
              </button>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
