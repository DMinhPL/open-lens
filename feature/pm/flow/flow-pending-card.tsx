"use client";

/**
 * Flow Analytics → Time in Pending: how long Tasks and Bugs sat in Pending / On hold during the range.
 * Residence only: OpenLens cannot tell *why* a ticket was pending, so this is not a blocker count.
 *
 * Summary tiles per type (typical, P85, tickets, total days waited), then every ticket with Pending
 * time, longest first. Tickets above their type's P85 are marked; a row opens the ticket in OpenProject.
 */
import { useMemo, useState } from "react";
import { ExternalLink, PauseCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CFD_STAGES } from "@/core/domain/cfd-stages";
import { LOW_CONFIDENCE_SAMPLE_SIZE } from "@/core/domain/flow-report";
import type { FlowPendingDuration, FlowPendingSummary } from "@/core/domain/types";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { cn } from "@/core/utils";
import { FlowSectionHelp } from "./flow-help";
import { TicketCountButton, type ShowTickets } from "./ticket-count-button";

const TYPES = ["Task", "Bug"] as const;
type TypeFilter = "all" | (typeof TYPES)[number];

const PENDING_COLOR = CFD_STAGES.find((stage) => stage.key === "pending")?.color ?? "var(--muted-foreground)";

function formatDays(days: number | null): string {
  return days === null ? "—" : `${days} d`;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function SummaryTile({
  summary,
  durations,
  onShowTickets,
}: Readonly<{ summary: FlowPendingSummary; durations: FlowPendingDuration[]; onShowTickets: ShowTickets }>) {
  const totalDays = round1(durations.reduce((sum, row) => sum + row.pendingDays, 0));
  return (
    <div className={cn("flow-pending-card__tile flex flex-col gap-2 rounded-lg border p-4", `flow-pending-card__tile--${summary.type.toLowerCase()}`)}>
      <div className="flow-pending-card__tile-head flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{summary.type}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {summary.lowConfidence && summary.n > 0 ? (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/10 px-1.5 text-[10px] font-normal text-amber-700 dark:text-amber-300"
              title={`Fewer than ${LOW_CONFIDENCE_SAMPLE_SIZE} tickets: treat these numbers as a rough hint.`}
            >
              Low sample
            </Badge>
          ) : null}
          <TicketCountButton
            tickets={durations.map((row) => row.ticket)}
            onShow={onShowTickets}
            title={`${summary.type} · Time in Pending`}
            context="Pending during the range"
            className="tabular-nums"
          >
            {summary.n} ticket{summary.n === 1 ? "" : "s"}
          </TicketCountButton>
        </span>
      </div>
      {summary.n === 0 ? (
        <p className="text-xs text-muted-foreground">No {summary.type.toLowerCase()} was pending in this range.</p>
      ) : (
        <dl className="flow-pending-card__figures grid grid-cols-3 gap-2">
          <div>
            <dt className="text-[11px] text-muted-foreground">Typical (P50)</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatDays(summary.medianDays)}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">P85</dt>
            <dd className="text-lg font-semibold tabular-nums">{formatDays(summary.p85Days)}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-muted-foreground">Total waited</dt>
            <dd className="text-lg font-semibold tabular-nums">{totalDays} d</dd>
          </div>
        </dl>
      )}
    </div>
  );
}

export function FlowPendingCard({
  summary,
  durations,
  onShowTickets,
}: Readonly<{ summary: FlowPendingSummary[]; durations: FlowPendingDuration[]; onShowTickets: ShowTickets }>) {
  const { settings } = useOpSettings();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const p85ByType = useMemo(() => new Map(summary.map((row) => [row.type, row.p85Days])), [summary]);
  const rows = useMemo(
    () => durations.filter((row) => typeFilter === "all" || row.type === typeFilter).sort((a, b) => b.pendingDays - a.pendingDays),
    [durations, typeFilter],
  );
  const longest = Math.max(1, ...rows.map((row) => row.pendingDays));
  const countByType = (type: TypeFilter) => (type === "all" ? durations.length : durations.filter((row) => row.type === type).length);

  return (
    <Card className="flow-pending-card flow-page__pending-card">
      <CardHeader className="flow-pending-card__header gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle className="flow-pending-card__title flex items-center gap-2 text-sm">
              <PauseCircle className="size-4 text-muted-foreground" aria-hidden />
              Time in Pending
            </CardTitle>
            <CardDescription className="flow-pending-card__description text-xs">
              How long Tasks and Bugs sat in Pending or On hold during the selected range.
            </CardDescription>
          </div>
          <FlowSectionHelp topic="timeInPending" />
        </div>
        <p className="flow-pending-card__callout rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Waiting time, not a blocker count.</span> OpenLens sees that a ticket was pending, not why:
          it may be waiting on a decision, a customer or another team. Use the list to ask.
        </p>
      </CardHeader>

      <CardContent className="flow-pending-card__content space-y-4">
        <div className="flow-pending-card__tiles grid gap-3 sm:grid-cols-2">
          {TYPES.map((type) => {
            const row = summary.find((item) => item.type === type) ?? { type, medianDays: null, p85Days: null, n: 0, lowConfidence: true };
            return <SummaryTile key={type} summary={row} durations={durations.filter((item) => item.type === type)} onShowTickets={onShowTickets} />;
          })}
        </div>

        {durations.length === 0 ? (
          <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">No ticket was pending in this range.</p>
        ) : (
          <div className="flow-pending-card__list space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium">Pending tickets, longest first</p>
              <div className="flex gap-1.5" role="group" aria-label="Filter by type">
                {(["all", ...TYPES] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={typeFilter === type}
                    onClick={() => setTypeFilter(type)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      typeFilter === type ? "border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {type === "all" ? "All" : type}
                    <span className="tabular-nums opacity-70">{countByType(type)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flow-pending-card__scroll-area max-h-[24rem] overflow-auto rounded-md border *:data-[slot=table-container]:overflow-visible">
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead>Ticket</TableHead>
                    <TableHead>Status now</TableHead>
                    <TableHead>Time in Pending</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const url = getWorkPackageUrl(settings?.instanceUrl, row.ticket.id);
                    const p85 = p85ByType.get(row.type);
                    const aboveP85 = p85 != null && row.pendingDays > p85;
                    return (
                      <TableRow
                        key={row.ticket.id}
                        className="flow-pending-card__row group/row cursor-pointer"
                        onClick={(event) => {
                          if ((event.target as HTMLElement).closest("a")) return;
                          window.open(url, "_blank", "noopener,noreferrer");
                        }}
                      >
                        <TableCell className="max-w-0 w-[55%]">
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={row.ticket.subject}
                            className="flex min-w-0 items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            <span className="shrink-0 font-mono text-xs text-muted-foreground group-hover/row:text-primary">#{row.ticket.id}</span>
                            <span className="truncate group-hover/row:underline">{row.ticket.subject || "(no subject)"}</span>
                            <Badge variant="outline" className="shrink-0 px-1.5 text-[10px] font-normal text-muted-foreground">
                              {row.type}
                            </Badge>
                            <ExternalLink className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100" aria-hidden />
                          </a>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{row.ticket.status}</TableCell>
                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className={cn("w-14 text-right font-medium tabular-nums", aboveP85 && "text-amber-700 dark:text-amber-300")}>
                              {formatDays(row.pendingDays)}
                            </span>
                            <span aria-hidden className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                              <span className="block h-full rounded-full" style={{ width: `${(row.pendingDays / longest) * 100}%`, backgroundColor: PENDING_COLOR }} />
                            </span>
                            {aboveP85 ? (
                              <Badge
                                variant="outline"
                                className="border-amber-500/30 bg-amber-500/10 px-1.5 text-[10px] font-normal text-amber-700 dark:text-amber-300"
                                title={`Longer than 85% of ${row.type.toLowerCase()}s (P85 ${formatDays(p85)})`}
                              >
                                Above P85
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Calendar time inside the range; repeat visits added up. Select a ticket to open it in OpenProject.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
