"use client";

/**
 * Flow Analytics → Time in status: how long Tasks, Bugs and Feedback *stay* in each stage (residence time).
 * It is calendar time, not effort: nights, weekends and waiting all count. Values come from
 * `stageResidence` (all visits to a stage added up, clipped to the selected range, open stays
 * counted up to "as of") summarised per type with nearest-rank P50/P85.
 *
 * Each row is a range bar on one scale shared by both panels: the solid part reaches the median,
 * the pale part continues to P85.
 */
import { Clock, Info } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CFD_STAGES, type CfdStage } from "@/core/domain/cfd-stages";
import { LOW_CONFIDENCE_SAMPLE_SIZE } from "@/core/domain/flow-report";
import type { FlowResidenceSummary } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { DEV_WORK_TYPES } from "@/core/domain/work-types";
import { LowSampleBadge } from "@/feature/pm/components/low-sample-badge";
import { formatDays } from "@/feature/pm/report-format";
import { FlowSectionHelp } from "./flow-help";
import { TicketCountButton, type ShowTickets } from "@/feature/pm/components/ticket-count-button";

const TYPES = DEV_WORK_TYPES;
/** Task and Bug always get a panel; Feedback only when it has data, so most projects do not show an empty third panel. */
const ALWAYS_SHOWN = new Set<string>(["Task", "Bug"]);
const STAGE_INFO = new Map(CFD_STAGES.map((stage, index) => [stage.key as CfdStage, { ...stage, order: index }]));

/** What staying in each stage usually means, so the numbers read as waiting/working, not effort. */
const STAGE_HINT: Partial<Record<CfdStage, string>> = {
  backlog: "Waiting to be picked up",
  pending: "On hold or waiting for a decision",
  inProgress: "Being built or reworked",
  qc: "Waiting for or under review",
};

function TypePanel({
  type,
  rows,
  scale,
  onShowTickets,
}: Readonly<{ type: (typeof TYPES)[number]; rows: FlowResidenceSummary[]; scale: number; onShowTickets: ShowTickets }>) {
  const ordered = [...rows].sort((a, b) => (STAGE_INFO.get(a.stage)?.order ?? 99) - (STAGE_INFO.get(b.stage)?.order ?? 99));
  const slowest = ordered.reduce<FlowResidenceSummary | null>(
    (best, row) => (row.medianDays !== null && !row.lowConfidence && (best === null || row.medianDays > (best.medianDays ?? 0)) ? row : best),
    null,
  );
  const excluded = rows[0] ? { noHistory: rows[0].excludedNoHistory, unknown: rows[0].excludedUnknownInitialState } : null;

  return (
    <section className={cn("flow-time-in-status__panel flex flex-col gap-3 rounded-lg border p-4", `flow-time-in-status__panel--${type.toLowerCase()}`)}>
      <header className="flow-time-in-status__panel-header flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="flow-time-in-status__panel-title text-sm font-semibold">{type}</h3>
        {slowest ? (
          <p className="flow-time-in-status__slowest text-xs text-muted-foreground">
            Longest typical stay: <span className="font-medium text-foreground">{STAGE_INFO.get(slowest.stage)?.label}</span> ({formatDays(slowest.medianDays)})
          </p>
        ) : null}
      </header>

      <ul className="flow-time-in-status__rows space-y-3">
        {ordered.map((row) => {
          const stage = STAGE_INFO.get(row.stage);
          const color = stage?.color ?? "var(--muted-foreground)";
          const medianWidth = row.medianDays === null ? 0 : (row.medianDays / scale) * 100;
          const p85Width = row.p85Days === null ? 0 : (row.p85Days / scale) * 100;
          const empty = row.n === 0;
          return (
            <li key={row.stage} className={cn("flow-time-in-status__row", empty && "opacity-60")}>
              <div className="flow-time-in-status__row-head flex items-baseline justify-between gap-3">
                <span className="flow-time-in-status__stage flex min-w-0 items-baseline gap-2">
                  <span aria-hidden className="size-2.5 shrink-0 translate-y-px rounded-full" style={{ backgroundColor: color }} />
                  <span className="font-medium">{stage?.label ?? row.stage}</span>
                  <span className="truncate text-xs text-muted-foreground">{STAGE_HINT[row.stage]}</span>
                </span>
                <span className="flow-time-in-status__sample flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  {row.lowConfidence && !empty ? (
                    <LowSampleBadge className="flow-time-in-status__low-sample" />
                  ) : null}
                  <TicketCountButton
                    tickets={row.tickets ?? []}
                    onShow={onShowTickets}
                    title={`${type} · ${stage?.label ?? row.stage}`}
                    context="In this stage during the range"
                    className="tabular-nums"
                  >
                    {row.n} ticket{row.n === 1 ? "" : "s"}
                  </TicketCountButton>
                </span>
              </div>

              {empty ? (
                <p className="mt-1 text-xs text-muted-foreground">No {type.toLowerCase()} spent time here in this range.</p>
              ) : (
                <div className="mt-1.5 flex items-center gap-3">
                  <div
                    className="flow-time-in-status__track relative h-3 flex-1 overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={`${stage?.label}: half of ${type.toLowerCase()}s stayed ${formatDays(row.medianDays)} or less, 85% stayed ${formatDays(row.p85Days)} or less`}
                  >
                    <span className="flow-time-in-status__p85 absolute inset-y-0 left-0 rounded-full" style={{ width: `${p85Width}%`, backgroundColor: color, opacity: 0.28 }} />
                    <span
                      className={cn("flow-time-in-status__median progress-shimmer absolute inset-y-0 left-0 rounded-full", row.lowConfidence && "opacity-60")}
                      style={{ width: `${medianWidth}%`, backgroundColor: color }}
                    />
                  </div>
                  <span className="flow-time-in-status__figures w-36 shrink-0 text-right text-xs tabular-nums">
                    <span className="font-number font-semibold text-foreground">{formatDays(row.medianDays)}</span>
                    <span className="text-muted-foreground"> typical · </span>
                    <span className="font-number text-foreground">{formatDays(row.p85Days)}</span>
                    <span className="text-muted-foreground"> P85</span>
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {excluded && excluded.noHistory + excluded.unknown > 0 ? (
        <p className="flow-time-in-status__excluded text-[11px] text-muted-foreground">
          Not counted:{" "}
          {[
            excluded.noHistory > 0 ? `${excluded.noHistory} without status history` : "",
            excluded.unknown > 0 ? `${excluded.unknown} with an unknown starting status` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}
    </section>
  );
}

export function FlowTimeInStatusCard({ rows, onShowTickets }: Readonly<{ rows: FlowResidenceSummary[]; onShowTickets: ShowTickets }>) {
  const visibleTypes = TYPES.filter((type) => ALWAYS_SHOWN.has(type) || rows.some((row) => row.type === type && row.n > 0));
  const scale = Math.max(1, ...rows.map((row) => row.p85Days ?? row.medianDays ?? 0));
  return (
    <Card className="flow-time-in-status flow-page__time-in-status-card">
      <CardHeader className="flow-time-in-status__header gap-3">
        <div className="flex flex-col gap-1">
          <div className="flow-time-in-status__heading flex items-center justify-between gap-2">
            <CardTitle className="flow-time-in-status__title flex items-center gap-2 text-sm">
              <Clock className="size-4 text-muted-foreground" aria-hidden />
              Time in status
            </CardTitle>
            <FlowSectionHelp topic="timeInStatus" />
          </div>
          <CardDescription className="flow-time-in-status__description text-xs">
            How long Tasks, Bugs and Feedback stay in each stage, so you can see where work waits the longest.
          </CardDescription>
        </div>
        <div className="flow-time-in-status__callout flex gap-2.5 rounded-md border border-sky-500/30 bg-sky-500/5 p-3 text-xs">
          <Info className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
          <div className="space-y-1">
            <p className="font-medium text-foreground">Residence time, not working hours</p>
            <p className="text-muted-foreground">
              Calendar time from entering a stage until leaving it: nights, weekends and waiting all count. 5 days in In Progress means the
              ticket sat there for 5 days, not that someone worked on it for 5 days. Only time inside the selected range counts, repeat visits
              to a stage are added up, and a stay that is still open counts up to the end of the range.
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flow-time-in-status__content space-y-3">
        {rows.length === 0 ? (
          <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">No status history in this range.</p>
        ) : (
          <div className={cn("flow-time-in-status__panels grid gap-4 lg:grid-cols-2", visibleTypes.length > 2 && "xl:grid-cols-3")}>
            {visibleTypes.map((type) => (
              <TypePanel key={type} type={type} rows={rows.filter((row) => row.type === type)} scale={scale} onShowTickets={onShowTickets} />
            ))}
          </div>
        )}

        <div className="flow-time-in-status__legend flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-5 rounded-full bg-foreground/70" />
            Typical (P50): half the tickets stayed this long or less
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-5 rounded-full bg-foreground/20" />
            P85: 85% stayed this long or less
          </span>
          <span>Both panels share one scale. Low sample = fewer than {LOW_CONFIDENCE_SAMPLE_SIZE} tickets.</span>
        </div>
      </CardContent>
    </Card>
  );
}
