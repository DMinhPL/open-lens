"use client";

/**
 * Quality Analytics → first-pass acceptance: of the Tasks, Bugs and Feedback that first reached QC in the range,
 * how many passed on the first check and how many were sent back. One row per type (Task, Bug, all),
 * each with its pass rate, a passed/returned bar and the undecided groups; every number opens its tickets.
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { QualityDecisionSummary } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { TicketCountButton, type ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { QualitySectionHelp } from "./quality-help";

const PASS_COLOR = CHART_COLORS.aqua;
const RETURN_COLOR = CHART_COLORS.red;

const TYPE_LABEL: Record<QualityDecisionSummary["type"], string> = { Task: "Tasks", Bug: "Bugs", Feedback: "Feedback", Total: "All" };

function DecisionRow({ summary, onShowTickets }: Readonly<{ summary: QualityDecisionSummary; onShowTickets: ShowTickets }>) {
  const label = TYPE_LABEL[summary.type];
  const context = `First-pass acceptance · ${label}`;
  const total = summary.type === "Total";
  return (
    <div className={cn("quality-first-pass-card__row grid gap-x-4 gap-y-2 px-1 py-3 sm:grid-cols-[6rem_minmax(0,1fr)]", total && "rounded-md bg-muted/40 px-3")}>
      <div className="quality-first-pass-card__rate flex items-baseline gap-2 sm:flex-col sm:items-start sm:gap-0">
        <span className={cn("text-sm", total ? "font-semibold" : "font-medium")}>{label}</span>
        <span className="text-2xl font-semibold tabular-nums font-number">{summary.passRatePercent === null ? "—" : `${Math.round(summary.passRatePercent)}%`}</span>
        <span className="text-[11px] text-muted-foreground">{summary.passRatePercent === null ? "no decisions yet" : "passed first time"}</span>
      </div>
      <div className="quality-first-pass-card__detail flex min-w-0 flex-col justify-center gap-2">
        {summary.decidedCount > 0 ? (
          <div
            className="quality-first-pass-card__bar progress-shimmer flex h-3 w-full overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={`${summary.passCount} passed, ${summary.returnCount} returned`}
          >
            <span className="h-full" style={{ width: `${(summary.passCount / summary.decidedCount) * 100}%`, backgroundColor: PASS_COLOR }} />
            <span className="h-full border-l border-card" style={{ width: `${(summary.returnCount / summary.decidedCount) * 100}%`, backgroundColor: RETURN_COLOR }} />
          </div>
        ) : (
          <div className="quality-first-pass-card__bar-empty h-3 w-full rounded-full border border-dashed" aria-hidden />
        )}
        <div className="quality-first-pass-card__counts flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-sm" style={{ backgroundColor: PASS_COLOR }} />
            Passed
            <TicketCountButton tickets={summary.passTickets} onShow={onShowTickets} title="Passed QC first time" context={context} className="font-semibold tabular-nums font-number text-foreground" />
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-sm" style={{ backgroundColor: RETURN_COLOR }} />
            Returned
            <TicketCountButton tickets={summary.returnTickets} onShow={onShowTickets} title="Returned by QC" context={context} className="font-semibold tabular-nums font-number text-foreground" />
          </span>
          <span className="inline-flex items-center gap-1.5" title="Still waiting in QC">
            <span aria-hidden className="size-2 rounded-sm border border-dashed border-muted-foreground" />
            No decision
            <TicketCountButton tickets={summary.noDecisionTickets} onShow={onShowTickets} title="No QC decision yet" context={context} className="font-semibold tabular-nums font-number text-foreground" />
          </span>
          <span className="inline-flex items-center gap-1.5" title="Entered QC in the last 7 days of the range">
            <span aria-hidden className="size-2 rounded-sm bg-muted-foreground/30" />
            Too recent
            <TicketCountButton tickets={summary.immatureTickets} onShow={onShowTickets} title="Entered QC too recently" context={context} className="font-semibold tabular-nums font-number text-foreground" />
          </span>
        </div>
      </div>
    </div>
  );
}

export function QualityFirstPassCard({ byType, onShowTickets }: Readonly<{ byType: QualityDecisionSummary[] | undefined; onShowTickets: ShowTickets }>) {
  return (
    <Card className="quality-first-pass-card quality-page__first-pass-card">
      <CardHeader className="quality-first-pass-card__header gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="quality-first-pass-card__title text-sm">First-pass acceptance</CardTitle>
          <QualitySectionHelp topic="firstPass" />
        </div>
        <CardDescription className="quality-first-pass-card__description text-xs">
          Of the Tasks, Bugs and Feedback that first reached QC in this range, how much passed on the first check.
        </CardDescription>
      </CardHeader>
      <CardContent className="quality-first-pass-card__content">
        {!byType ? (
          <div className="space-y-2" aria-label="Loading">
            {[0, 1, 2].map((index) => (
              <div key={index} className="h-16 animate-pulse rounded-md bg-muted/50" />
            ))}
          </div>
        ) : (
          <div className="quality-first-pass-card__rows divide-y">
            {byType.map((summary) => (
              <DecisionRow key={summary.type} summary={summary} onShowTickets={onShowTickets} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
