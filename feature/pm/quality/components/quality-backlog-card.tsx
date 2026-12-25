"use client";

/**
 * Quality Analytics → open Bugs by priority, right now. Rows run from most to least urgent with a
 * priority colour, a bar scaled to the largest group and the group's share; a stacked bar on top
 * shows the whole backlog at a glance. Every row and the total open their Bugs.
 */
import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { QualityBugBacklogBucket } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { TicketCountButton, uniqueTickets, type ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { percent } from "@/feature/pm/report-format";
import { QualitySectionHelp } from "./quality-help";

const NO_PRIORITY = "No priority";

/**
 * OpenProject's default priorities, most urgent first. Unknown custom priorities sort after them
 * (by count, as the report gives them) and No priority goes last.
 */
const PRIORITY_STYLE: { match: string[]; color: string; urgent?: boolean }[] = [
  { match: ["immediate", "critical", "blocker"], color: CHART_COLORS.red, urgent: true },
  { match: ["urgent"], color: CHART_COLORS.pink, urgent: true },
  { match: ["high"], color: CHART_COLORS.orange },
  { match: ["normal", "medium"], color: CHART_COLORS.blue },
  { match: ["low"], color: CHART_COLORS.slate },
];

type BacklogRow = QualityBugBacklogBucket & { rank: number; color: string | null; urgent: boolean; muted: boolean };

function toRows(buckets: QualityBugBacklogBucket[]): BacklogRow[] {
  return buckets
    .map((bucket, index) => {
      const name = bucket.key.trim().toLowerCase();
      const styleIndex = PRIORITY_STYLE.findIndex((style) => style.match.includes(name));
      const style = PRIORITY_STYLE[styleIndex];
      const muted = bucket.key === NO_PRIORITY;
      return {
        ...bucket,
        rank: muted ? 1000 : styleIndex >= 0 ? styleIndex : PRIORITY_STYLE.length + index,
        color: style?.color ?? null,
        urgent: style?.urgent ?? false,
        muted,
      };
    })
    .sort((a, b) => a.rank - b.rank);
}

export function QualityBacklogCard({
  buckets,
  loading,
  onShowTickets,
}: Readonly<{
  buckets: QualityBugBacklogBucket[];
  loading?: boolean;
  onShowTickets: ShowTickets;
}>) {
  const rows = useMemo(() => toRows(buckets), [buckets]);
  const allTickets = useMemo(() => uniqueTickets(rows.map((row) => row.tickets)), [rows]);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const largest = Math.max(1, ...rows.map((row) => row.count));
  const urgentCount = rows.filter((row) => row.urgent).reduce((sum, row) => sum + row.count, 0);

  return (
    <Card className="quality-backlog-card quality-page__backlog-card">
      <CardHeader className="quality-backlog-card__header gap-3">
        <div className="quality-backlog-card__heading flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <CardTitle className="quality-backlog-card__title text-sm">Open Bugs by priority</CardTitle>
          <div className="quality-backlog-card__meta flex items-center gap-1">
            <p className="quality-backlog-card__summary text-xs tabular-nums text-muted-foreground">
              <TicketCountButton tickets={allTickets} onShow={onShowTickets} title="Open Bugs" context="All priorities">
                {total} open Bug{total === 1 ? "" : "s"}
              </TicketCountButton>
              {urgentCount > 0 ? <span className="quality-backlog-card__urgent font-medium text-red-600 dark:text-red-400"> · {urgentCount} urgent</span> : null}
            </p>
            <QualitySectionHelp topic="bugBacklog" />
          </div>
        </div>
        <CardDescription className="quality-backlog-card__description text-xs">
          Every unfinished Bug right now, most urgent first. Select a priority to see its Bugs.
        </CardDescription>
        {total > 0 ? (
          <div className="quality-backlog-card__distribution progress-shimmer flex h-2.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            {rows.map((row) => (
              <span
                key={row.key}
                className={cn("quality-backlog-card__distribution-part h-full border-r border-card last:border-r-0", !row.color && "bg-zinc-400/60")}
                style={{ width: `${(row.count / total) * 100}%`, backgroundColor: row.color ?? undefined }}
                title={`${row.key}: ${row.count}`}
              />
            ))}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="quality-backlog-card__content">
        {loading && rows.length === 0 ? (
          <div className="quality-backlog-card__loading space-y-2" aria-label="Loading">
            {[0, 1, 2].map((index) => (
              <div key={index} className="h-10 animate-pulse rounded-md bg-muted/50" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="quality-backlog-card__empty rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">No open Bugs.</p>
        ) : (
          <ul className="quality-backlog-card__list -mx-2 space-y-0.5">
            {rows.map((row) => (
              <li key={row.key} className="quality-backlog-card__item">
                <button
                  type="button"
                  onClick={() => onShowTickets(row.key, "Open Bugs", row.tickets)}
                  aria-label={`${row.key}: ${row.count} open Bug${row.count === 1 ? "" : "s"}, ${percent(row.count, total)}. Show Bugs.`}
                  className="quality-backlog-card__row group/row grid w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <span
                    aria-hidden
                    className={cn("quality-backlog-card__dot size-2.5 rounded-full", row.muted && "border border-dashed border-muted-foreground")}
                    style={{ backgroundColor: row.muted ? undefined : (row.color ?? "var(--muted-foreground)") }}
                  />
                  <span className="quality-backlog-card__body flex min-w-0 flex-col gap-1.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn("quality-backlog-card__label truncate", row.muted && "italic text-muted-foreground")} title={row.key}>
                        {row.key}
                      </span>
                      {row.urgent ? (
                        <span className="quality-backlog-card__urgent-badge rounded bg-red-500/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">
                          Urgent
                        </span>
                      ) : null}
                    </span>
                    <span aria-hidden className="quality-backlog-card__track h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <span
                        className={cn("quality-backlog-card__bar progress-shimmer block h-full rounded-full", !row.color && "bg-zinc-400")}
                        style={{ width: `${(row.count / largest) * 100}%`, backgroundColor: row.color ?? undefined }}
                      />
                    </span>
                  </span>
                  <span className="quality-backlog-card__figures flex flex-col items-end leading-tight">
                    <span className="quality-backlog-card__count font-semibold tabular-nums font-number">{row.count}</span>
                    <span className="quality-backlog-card__share text-xs tabular-nums font-number text-muted-foreground">{percent(row.count, total)}</span>
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="quality-backlog-card__chevron size-4 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-visible/row:opacity-100"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
