"use client";

/**
 * Quality Analytics → reopen rate: of the Tasks, Bugs and Feedback completed in the range (and past the reopen
 * window), how many came back. A big rate, a meter of reopened vs stayed done, and the three ticket
 * groups behind it (counted, reopened, too recent), each opening its tickets.
 */
import type { ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { MemberTicketRef, QualityReopenReport } from "@/core/domain/types";
import { TicketCountButton, type ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { QualitySectionHelp } from "./quality-help";

function Group({
  label,
  hint,
  tickets,
  color,
  onShowTickets,
}: Readonly<{ label: string; hint: ReactNode; tickets: MemberTicketRef[]; color?: string; onShowTickets: ShowTickets }>) {
  return (
    <div className="quality-reopen-card__group flex min-w-0 flex-col gap-0.5 rounded-md border px-3 py-2">
      <span className="quality-reopen-card__group-label flex items-center gap-1.5 text-xs text-muted-foreground">
        {color ? <span aria-hidden className="size-2 rounded-sm" style={{ backgroundColor: color }} /> : null}
        {label}
      </span>
      <TicketCountButton
        tickets={tickets}
        onShow={onShowTickets}
        title={label}
        context="Reopen rate"
        className="quality-reopen-card__group-value self-start text-xl font-semibold tabular-nums font-number"
      />
      <span className="quality-reopen-card__group-hint text-[11px] leading-snug text-muted-foreground">{hint}</span>
    </div>
  );
}

export function QualityReopenCard({ reopen, onShowTickets }: Readonly<{ reopen: QualityReopenReport | undefined; onShowTickets: ShowTickets }>) {
  const stayed = reopen ? reopen.matureCount - reopen.reopenedCount : 0;
  return (
    <Card className="quality-reopen-card quality-page__reopen-card">
      <CardHeader className="quality-reopen-card__header gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="quality-reopen-card__title text-sm">Reopen rate</CardTitle>
          <QualitySectionHelp topic="reopen" />
        </div>
        <CardDescription className="quality-reopen-card__description text-xs">
          Finished Tasks, Bugs and Feedback that came back within {reopen?.windowDays ?? 14} days.
        </CardDescription>
      </CardHeader>
      <CardContent className="quality-reopen-card__content flex flex-col gap-4">
        {!reopen ? (
          <div className="h-40 animate-pulse rounded-md bg-muted/50" aria-label="Loading" />
        ) : (
          <>
            <div className="quality-reopen-card__headline flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-300" aria-hidden>
                <RotateCcw className="size-5" />
              </span>
              {reopen.ratePercent === null ? (
                <div className="flex flex-col">
                  <span className="text-3xl font-semibold text-muted-foreground">—</span>
                  <span className="text-xs text-muted-foreground">No completed ticket is past the {reopen.windowDays}-day window yet.</span>
                </div>
              ) : (
                <div className="flex flex-col">
                  <span className="quality-reopen-card__rate text-3xl font-semibold tabular-nums font-number">{reopen.ratePercent.toFixed(1)}%</span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {reopen.reopenedCount} of {reopen.matureCount} completed tickets reopened
                  </span>
                </div>
              )}
            </div>
            {reopen.matureCount > 0 ? (
              <div
                className="quality-reopen-card__meter progress-shimmer flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={`${reopen.reopenedCount} reopened, ${stayed} stayed done`}
              >
                <span className="h-full" style={{ width: `${(reopen.reopenedCount / reopen.matureCount) * 100}%`, backgroundColor: CHART_COLORS.orange }} />
                <span className="h-full border-l border-card" style={{ width: `${(stayed / reopen.matureCount) * 100}%`, backgroundColor: CHART_COLORS.aqua }} />
              </div>
            ) : null}
            <div className="quality-reopen-card__groups grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Group label="Completed" hint={`Done in range, past ${reopen.windowDays} days`} tickets={reopen.completedTickets} color={CHART_COLORS.aqua} onShowTickets={onShowTickets} />
              <Group label="Reopened" hint={`Came back within ${reopen.windowDays} days`} tickets={reopen.reopenedTickets} color={CHART_COLORS.orange} onShowTickets={onShowTickets} />
              <Group label="Too recent" hint={`Done less than ${reopen.windowDays} days ago; not counted yet`} tickets={reopen.immatureTickets} onShowTickets={onShowTickets} />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
