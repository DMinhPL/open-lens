"use client";

/**
 * Flow Analytics → Aging: every unfinished Task/Bug with how long it has sat in its current stage
 * and overall. Stage chips filter the rows, the Stage / Stage age / Item age headings sort them,
 * and a row (or its ticket link) opens the work package in OpenProject in a new tab.
 */
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CFD_STAGES, type CfdStage } from "@/core/domain/cfd-stages";
import { AGING_CRITICAL_DAYS, AGING_WARNING_DAYS } from "@/core/domain/flow-report";
import type { AgingFlag, FlowAgingRow } from "@/core/domain/types";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { cn } from "@/core/utils";
import { FlowSectionHelp } from "./flow-help";

type SortKey = "stage" | "stageAgeDays" | "itemAgeDays";
type SortState = { key: SortKey; direction: "asc" | "desc" };
type StageFilter = "all" | CfdStage;

const STAGE_INFO = new Map(CFD_STAGES.map((stage) => [stage.key as CfdStage, stage]));
const STAGE_ORDER = new Map(CFD_STAGES.map((stage, index) => [stage.key as CfdStage, index]));

const FLAG_STYLES: Record<AgingFlag, { label: string; badge: string; text: string; bar: string }> = {
  critical: {
    label: "Critical",
    badge: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
    text: "text-red-700 dark:text-red-300",
    bar: "bg-red-500",
  },
  warning: {
    label: "Warning",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    text: "text-amber-700 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  ok: {
    label: "OK",
    badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    text: "text-foreground",
    bar: "bg-emerald-500",
  },
  unknown: {
    label: "Unknown",
    badge: "border-zinc-500/30 bg-zinc-500/10 text-muted-foreground",
    text: "text-muted-foreground",
    bar: "bg-zinc-400",
  },
};

function stageLabel(stage: CfdStage): string {
  return STAGE_INFO.get(stage)?.label ?? stage;
}

/** Sorts by the chosen column; unknown ages always go last, ties fall back to the longest stage age. */
function compareRows(a: FlowAgingRow, b: FlowAgingRow, { key, direction }: SortState): number {
  const sign = direction === "asc" ? 1 : -1;
  if (key === "stage") {
    const byStage = ((STAGE_ORDER.get(a.stage) ?? 0) - (STAGE_ORDER.get(b.stage) ?? 0)) * sign;
    return byStage || (b.stageAgeDays ?? -1) - (a.stageAgeDays ?? -1);
  }
  const left = a[key];
  const right = b[key];
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return (left - right) * sign;
}

function formatDays(days: number | null): string {
  return days === null ? "unknown" : `${days} d`;
}

function SortableHead({
  label,
  sortKey,
  sort,
  onSort,
  className,
}: Readonly<{ label: string; sortKey: SortKey; sort: SortState; onSort: (key: SortKey) => void; className?: string }>) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead
      className={cn("flow-aging-card__column", className)}
      aria-sort={active ? (sort.direction === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "flow-aging-card__sort-button inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
        <Icon className="flow-aging-card__sort-icon size-3" aria-hidden />
      </button>
    </TableHead>
  );
}

export function FlowAgingCard({ rows, asOf }: Readonly<{ rows: FlowAgingRow[]; asOf: string | null | undefined }>) {
  const { settings } = useOpSettings();
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [sort, setSort] = useState<SortState>({ key: "stageAgeDays", direction: "desc" });

  const stageCounts = useMemo(() => {
    const counts = new Map<CfdStage, number>();
    for (const row of rows) counts.set(row.stage, (counts.get(row.stage) ?? 0) + 1);
    return CFD_STAGES.map((stage) => ({ key: stage.key as CfdStage, label: stage.label, color: stage.color, count: counts.get(stage.key) ?? 0 })).filter(
      (stage) => stage.count > 0,
    );
  }, [rows]);

  const flagCounts = useMemo(() => {
    const counts: Record<AgingFlag, number> = { critical: 0, warning: 0, ok: 0, unknown: 0 };
    for (const row of rows) counts[row.agingFlag] += 1;
    return counts;
  }, [rows]);

  const visibleRows = useMemo(
    () => rows.filter((row) => stageFilter === "all" || row.stage === stageFilter).sort((a, b) => compareRows(a, b, sort)),
    [rows, stageFilter, sort],
  );
  const longestStageAge = Math.max(1, ...visibleRows.map((row) => row.stageAgeDays ?? 0));

  const handleSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: key === "stage" ? "asc" : "desc" },
    );

  const asOfLabel = asOf ? new Date(asOf).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";

  return (
    <Card className="flow-aging-card flow-page__aging-card">
      <CardHeader className="flow-aging-card__header gap-3">
        <div className="flow-aging-card__heading flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <CardTitle className="flow-aging-card__title text-sm">
            Aging <span className="flow-aging-card__as-of font-normal text-muted-foreground">as of {asOfLabel}</span>
          </CardTitle>
          <div className="flow-aging-card__meta flex items-center gap-1">
            <p className="flow-aging-card__summary text-xs text-muted-foreground">
              {rows.length} ticket{rows.length === 1 ? "" : "s"}
              {flagCounts.critical > 0 ? <span className={cn("flow-aging-card__summary-critical", FLAG_STYLES.critical.text)}> · {flagCounts.critical} critical</span> : null}
              {flagCounts.warning > 0 ? <span className={cn("flow-aging-card__summary-warning", FLAG_STYLES.warning.text)}> · {flagCounts.warning} warning</span> : null}
            </p>
            <FlowSectionHelp topic="aging" />
          </div>
        </div>
        <CardDescription className="flow-aging-card__legend text-xs">
          Flag by time in the current stage: warning from {AGING_WARNING_DAYS} days, critical from {AGING_CRITICAL_DAYS} days. Select a ticket to open it in OpenProject.
        </CardDescription>
        <div className="flow-aging-card__stage-filter flex flex-wrap gap-1.5" role="group" aria-label="Filter by stage">
          {[{ key: "all" as const, label: "All stages", color: null, count: rows.length }, ...stageCounts].map((chip) => {
            const selected = stageFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                aria-pressed={selected}
                onClick={() => setStageFilter(chip.key)}
                className={cn(
                  "flow-aging-card__stage-chip inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  selected ? "flow-aging-card__stage-chip--selected border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {chip.color ? <span aria-hidden className="flow-aging-card__stage-dot size-2 rounded-full" style={{ backgroundColor: chip.color }} /> : null}
                {chip.label}
                <span className="flow-aging-card__stage-count tabular-nums opacity-70">{chip.count}</span>
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="flow-aging-card__content">
        {/* Only this area scrolls; the Table's own container is overflow-visible so the headings can stick. */}
        <div className="flow-aging-card__scroll-area max-h-[32rem] overflow-auto rounded-md border *:data-[slot=table-container]:overflow-visible">
          <Table className="flow-aging-card__table">
            <TableHeader className="flow-aging-card__head sticky top-0 z-10 bg-card">
              <TableRow className="flow-aging-card__column-row">
                <TableHead className="flow-aging-card__column flow-aging-card__column--ticket">Ticket</TableHead>
                <SortableHead label="Stage" sortKey="stage" sort={sort} onSort={handleSort} className="flow-aging-card__column--stage" />
                <SortableHead label="Stage age" sortKey="stageAgeDays" sort={sort} onSort={handleSort} className="flow-aging-card__column--stage-age" />
                <SortableHead label="Item age" sortKey="itemAgeDays" sort={sort} onSort={handleSort} className="flow-aging-card__column--item-age text-right" />
                <TableHead className="flow-aging-card__column flow-aging-card__column--assignee">Assignee</TableHead>
                <TableHead className="flow-aging-card__column flow-aging-card__column--flag">Flag</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="flow-aging-card__body">
              {visibleRows.length === 0 ? (
                <TableRow className="flow-aging-card__empty-row">
                  <TableCell colSpan={6} className="flow-aging-card__empty py-8 text-center text-sm text-muted-foreground">
                    No unfinished tickets in this stage.
                  </TableCell>
                </TableRow>
              ) : null}
              {visibleRows.map((row) => {
                const url = getWorkPackageUrl(settings?.instanceUrl, row.id);
                const flag = FLAG_STYLES[row.agingFlag];
                const stage = STAGE_INFO.get(row.stage);
                return (
                  <TableRow
                    key={row.id}
                    className={cn("flow-aging-card__row group/row cursor-pointer", `flow-aging-card__row--${row.agingFlag}`)}
                    // The whole row opens the ticket; the link inside handles keyboard, middle-click and copy-link.
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest("a")) return;
                      window.open(url, "_blank", "noopener,noreferrer");
                    }}
                  >
                    <TableCell className="flow-aging-card__cell flow-aging-card__cell--ticket max-w-0 w-[45%]">
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={row.subject}
                        className="flow-aging-card__link flex min-w-0 items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <span className="flow-aging-card__ticket-id shrink-0 font-mono text-xs text-muted-foreground group-hover/row:text-primary">#{row.id}</span>
                        <span className="flow-aging-card__ticket-subject truncate group-hover/row:underline">{row.subject || "(no subject)"}</span>
                        <Badge variant="outline" className="flow-aging-card__ticket-type shrink-0 px-1.5 text-[10px] font-normal text-muted-foreground">
                          {row.type}
                        </Badge>
                        <ExternalLink className="flow-aging-card__external-icon size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/row:opacity-100" aria-hidden />
                      </a>
                    </TableCell>
                    <TableCell className="flow-aging-card__cell flow-aging-card__cell--stage whitespace-nowrap">
                      <span className="flow-aging-card__stage inline-flex items-center gap-1.5">
                        <span aria-hidden className="flow-aging-card__stage-dot size-2 rounded-full" style={{ backgroundColor: stage?.color }} />
                        {stageLabel(row.stage)}
                      </span>
                    </TableCell>
                    <TableCell className="flow-aging-card__cell flow-aging-card__cell--stage-age whitespace-nowrap">
                      <div className="flow-aging-card__stage-age flex items-center gap-2">
                        <span className={cn("flow-aging-card__stage-age-value w-16 text-right font-medium tabular-nums", flag.text)}>
                          {formatDays(row.stageAgeDays)}
                        </span>
                        <span aria-hidden className="flow-aging-card__stage-age-track h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                          <span
                            className={cn("flow-aging-card__stage-age-bar block h-full rounded-full", flag.bar)}
                            style={{ width: `${Math.round(((row.stageAgeDays ?? 0) / longestStageAge) * 100)}%` }}
                          />
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="flow-aging-card__cell flow-aging-card__cell--item-age whitespace-nowrap text-right tabular-nums text-muted-foreground">
                      {formatDays(row.itemAgeDays)}
                    </TableCell>
                    <TableCell className="flow-aging-card__cell flow-aging-card__cell--assignee max-w-40 truncate" title={row.assignee}>
                      {row.assignee}
                    </TableCell>
                    <TableCell className="flow-aging-card__cell flow-aging-card__cell--flag">
                      <Badge variant="outline" className={cn("flow-aging-card__flag", `flow-aging-card__flag--${row.agingFlag}`, flag.badge)}>
                        {flag.label}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <p className="flow-aging-card__footnote mt-2 text-xs text-muted-foreground">
          Aging rows + start-not-observed reconcile to WIP.
        </p>
      </CardContent>
    </Card>
  );
}
