"use client";

/**
 * Flow Analytics → current WIP split one way (by stage or by assignee). Each row shows its count,
 * share of WIP and a bar scaled to the largest segment; selecting a row opens its tickets.
 * The stage card also draws a stacked bar of the whole WIP in workflow order.
 */
import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CFD_STAGES, type CfdStage } from "@/core/domain/cfd-stages";
import type { FlowSegment } from "@/core/domain/flow-report";
import { cn } from "@/core/utils";
import { percent } from "@/feature/pm/report-format";
import { FlowSectionHelp } from "./flow-help";
import { TicketCountButton, uniqueTickets, type ShowTickets } from "@/feature/pm/components/ticket-count-button";

export type FlowSegmentVariant = "stage" | "assignee";

/** What a row stands for, ready to draw: label and colour come from CFD_STAGES for stages. */
type SegmentRow = FlowSegment & { label: string; color: string | null; muted: boolean };

const STAGE_INFO = new Map(CFD_STAGES.map((stage, index) => [stage.key as string, { ...stage, order: index }]));
const OFF_WORKFLOW = new Set<string>(["unknown", "unmapped"] satisfies CfdStage[]);
const UNASSIGNED = "Unassigned";

function toInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function toRows(segments: FlowSegment[], variant: FlowSegmentVariant): SegmentRow[] {
  if (variant === "stage") {
    // Workflow order (Backlog → QC) reads better than count order; unknown/unmapped go last.
    return segments
      .map((segment) => {
        const stage = STAGE_INFO.get(segment.key);
        return { ...segment, label: stage?.label ?? segment.key, color: stage?.color ?? null, muted: !stage || OFF_WORKFLOW.has(segment.key) };
      })
      .sort((a, b) => Number(a.muted) - Number(b.muted) || (STAGE_INFO.get(a.key)?.order ?? 99) - (STAGE_INFO.get(b.key)?.order ?? 99));
  }
  // Keep the busiest people first (the report's order) but put Unassigned last.
  return segments
    .map((segment) => ({ ...segment, label: segment.key, color: null, muted: segment.key === UNASSIGNED }))
    .sort((a, b) => Number(a.muted) - Number(b.muted));
}

export function FlowSegmentCard({
  title,
  description,
  segments,
  variant,
  onSelect,
  onShowTickets,
}: Readonly<{
  title: string;
  description: string;
  segments: FlowSegment[];
  variant: FlowSegmentVariant;
  /** Opens the full ticket list behind the header total. */
  onShowTickets: ShowTickets;
  /** Called with the row's display label, so the tickets dialog shows "In Progress", not "inProgress". */
  onSelect: (segment: FlowSegment, label: string) => void;
}>) {
  const rows = useMemo(() => toRows(segments, variant), [segments, variant]);
  const allTickets = useMemo(() => uniqueTickets(rows.map((row) => row.tickets)), [rows]);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const largest = Math.max(1, ...rows.map((row) => row.count));
  const unit = variant === "stage" ? "stage" : "person";
  const units = variant === "stage" ? "stages" : "people";

  return (
    <Card className={cn("flow-segment-card flow-page__segment-card", `flow-segment-card--${variant}`)}>
      <CardHeader className="flow-segment-card__header gap-3">
        <div className="flow-segment-card__heading flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <CardTitle className="flow-segment-card__title text-sm">{title}</CardTitle>
          <div className="flow-segment-card__meta flex items-center gap-1">
            <p className="flow-segment-card__summary text-xs tabular-nums text-muted-foreground">
              <TicketCountButton tickets={allTickets} onShow={onShowTickets} title={title} context="All tickets">
                {total} ticket{total === 1 ? "" : "s"}
              </TicketCountButton>{" "}
              · {rows.length} {rows.length === 1 ? unit : units}
            </p>
            <FlowSectionHelp topic={variant === "stage" ? "byStage" : "byAssignee"} />
          </div>
        </div>
        <CardDescription className="flow-segment-card__description text-xs">{description}</CardDescription>
        {variant === "stage" && total > 0 ? (
          <div className="flow-segment-card__distribution progress-shimmer flex h-2.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            {rows.map((row) => (
              <span
                key={row.key}
                className="flow-segment-card__distribution-part h-full border-r border-card last:border-r-0"
                style={{ width: `${(row.count / total) * 100}%`, backgroundColor: row.color ?? undefined }}
                title={`${row.label}: ${row.count}`}
              />
            ))}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="flow-segment-card__content">
        {rows.length === 0 ? (
          <p className="flow-segment-card__empty rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
            No unfinished tickets.
          </p>
        ) : (
          <ul className={cn("flow-segment-card__list -mx-2 space-y-0.5", variant === "assignee" && "max-h-80 overflow-y-auto")}>
            {rows.map((row) => (
              <li key={row.key} className="flow-segment-card__item">
                <button
                  type="button"
                  onClick={() => onSelect(row, row.label)}
                  aria-label={`${row.label}: ${row.count} ticket${row.count === 1 ? "" : "s"}, ${percent(row.count, total)} of WIP. Show tickets.`}
                  className="flow-segment-card__row group/row grid w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {variant === "stage" ? (
                    <span aria-hidden className="flow-segment-card__dot size-2.5 rounded-full" style={{ backgroundColor: row.color ?? "var(--muted-foreground)" }} />
                  ) : (
                    <span
                      aria-hidden
                      className={cn(
                        "flow-segment-card__avatar flex size-7 items-center justify-center rounded-full text-[10px] font-semibold",
                        row.muted ? "border border-dashed text-muted-foreground" : "bg-primary/10 text-primary",
                      )}
                    >
                      {row.muted ? "–" : toInitials(row.label)}
                    </span>
                  )}
                  <span className="flow-segment-card__body flex min-w-0 flex-col gap-1.5">
                    <span className={cn("flow-segment-card__label truncate", row.muted && "italic text-muted-foreground")} title={row.label}>
                      {row.label}
                    </span>
                    <span aria-hidden className="flow-segment-card__track h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <span
                        className={cn("flow-segment-card__bar progress-shimmer block h-full rounded-full", variant === "assignee" && (row.muted ? "bg-zinc-400" : "bg-primary/70"))}
                        style={{ width: `${(row.count / largest) * 100}%`, backgroundColor: variant === "stage" ? (row.color ?? undefined) : undefined }}
                      />
                    </span>
                  </span>
                  <span className="flow-segment-card__figures flex flex-col items-end leading-tight">
                    <span className="flow-segment-card__count font-semibold tabular-nums font-number">{row.count}</span>
                    <span className="flow-segment-card__share text-xs tabular-nums font-number text-muted-foreground">{percent(row.count, total)}</span>
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="flow-segment-card__chevron size-4 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-visible/row:opacity-100"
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
