"use client";

/**
 * Daily Monitor ticket lists: the two exceptions (newly overdue, no status movement) and the
 * deadline list (overdue / due today / due tomorrow, switched with chips).
 */
import { useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CFD_STAGES } from "@/core/domain/cfd-stages";
import { NO_MOVEMENT_THRESHOLD_DAYS } from "@/core/domain/daily-exceptions";
import type { DailyReport, DailyReportTicket } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { DailySectionHelp, type DailyHelpTopic } from "./daily-help";
import { DailyTicketTable, formatDeadline, type DailyColumn } from "./daily-ticket-table";

const STAGE_INFO = new Map(CFD_STAGES.map((stage) => [stage.key as string, stage]));

function CountPill({ count, tone }: Readonly<{ count: number; tone: "danger" | "warning" | "neutral" }>) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums font-number",
        count === 0 ? "bg-muted text-muted-foreground" : tone === "danger" ? "bg-red-500/10 text-red-700 dark:text-red-300" : tone === "warning" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-muted text-foreground",
      )}
    >
      {count}
    </span>
  );
}

function ListCard({
  title,
  description,
  help,
  count,
  tone,
  notCovered,
  className,
  children,
}: Readonly<{
  title: string;
  description: string;
  help: DailyHelpTopic;
  count: number;
  tone: "danger" | "warning" | "neutral";
  notCovered?: number;
  className?: string;
  children: ReactNode;
}>) {
  return (
    <Card className={cn("daily-list-card", className)}>
      <CardHeader className="gap-1">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            {title} <CountPill count={count} tone={tone} />
          </CardTitle>
          <DailySectionHelp topic={help} />
        </div>
        <CardDescription className="text-xs">
          {description}
          {notCovered ? <span className="text-muted-foreground"> · {notCovered} tickets without history not checked</span> : null}
        </CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const EVIDENCE_LABEL: Record<NonNullable<DailyReportTicket["deadlineEvidence"]>, { label: string; title: string }> = {
  history: { label: "history", title: "Deadline found in the history" },
  "current-only": { label: "current only", title: "Only today's deadline is known; it may have changed" },
  uncertain: { label: "uncertain", title: "The deadline at that time could not be read reliably" },
};

const NEWLY_OVERDUE_COLUMNS: DailyColumn[] = [
  {
    key: "deadline",
    label: "Deadline",
    render: (ticket) => (
      <span className="inline-flex items-center gap-1.5">
        <span className="font-medium tabular-nums text-red-700 dark:text-red-300">{formatDeadline(ticket.deadline)}</span>
        {ticket.deadlineEvidence && ticket.deadlineEvidence !== "history" ? (
          <Badge variant="outline" className="px-1 py-0 text-[10px] font-normal text-muted-foreground" title={EVIDENCE_LABEL[ticket.deadlineEvidence].title}>
            {EVIDENCE_LABEL[ticket.deadlineEvidence].label}
          </Badge>
        ) : null}
      </span>
    ),
  },
  {
    key: "status",
    label: "Status",
    render: (ticket) =>
      ticket.statusAtPreviousStart && ticket.statusAtPreviousStart !== ticket.statusAtStart ? (
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          {ticket.statusAtPreviousStart} <ArrowRight className="size-3" aria-hidden /> <span className="text-foreground">{ticket.statusAtStart}</span>
        </span>
      ) : (
        <span className="text-xs">{ticket.statusAtStart ?? ticket.status}</span>
      ),
  },
];

function noMovementColumns(longest: number): DailyColumn[] {
  return [
    {
      key: "stage",
      label: "Stage",
      render: (ticket) => {
        const stage = ticket.stage ? STAGE_INFO.get(ticket.stage) : undefined;
        return (
          <span className="inline-flex items-center gap-1.5 text-xs">
            <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: stage?.color ?? "var(--muted-foreground)" }} />
            {stage?.label ?? ticket.stage ?? "—"}
          </span>
        );
      },
    },
    {
      key: "days",
      label: "Unchanged for",
      render: (ticket) => (
        <span className="flex items-center gap-2">
          <span className="w-10 text-right font-medium tabular-nums font-number">{ticket.daysInStage ?? "?"} d</span>
          <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
            <span className="progress-shimmer block h-full rounded-full bg-amber-500" style={{ width: `${((ticket.daysInStage ?? 0) / longest) * 100}%` }} />
          </span>
        </span>
      ),
    },
  ];
}

export function DailyAttentionCards({ report }: Readonly<{ report: DailyReport }>) {
  const { newlyOverdue, noStatusMovement, newlyOverdueNotCovered, noStatusMovementNotCovered } = report.exceptions;
  const stalled = [...noStatusMovement].sort((a, b) => (b.daysInStage ?? 0) - (a.daysInStage ?? 0));
  const longest = Math.max(1, ...stalled.map((ticket) => ticket.daysInStage ?? 0));
  return (
    <section className="daily-page__exceptions grid gap-4 lg:grid-cols-2">
      <ListCard
        title="Newly overdue"
        description="Missed their deadline on this day."
        help="newlyOverdue"
        count={newlyOverdue.length}
        tone="danger"
        notCovered={newlyOverdueNotCovered}
      >
        <DailyTicketTable tickets={newlyOverdue} columns={NEWLY_OVERDUE_COLUMNS} empty="No deadline was missed on this day." />
      </ListCard>
      <ListCard
        title="No status movement"
        description={`Started work whose stage has not changed for ${NO_MOVEMENT_THRESHOLD_DAYS}+ days. Not a productivity score.`}
        help="noMovement"
        count={stalled.length}
        tone="warning"
        notCovered={noStatusMovementNotCovered}
      >
        <DailyTicketTable tickets={stalled} columns={noMovementColumns(longest)} empty="Every started ticket moved recently." />
      </ListCard>
    </section>
  );
}

type DeadlineKey = "overdue" | "dueToday" | "dueTomorrow";

const DEADLINE_TABS: { key: DeadlineKey; label: string; tone: "danger" | "warning" | "neutral"; empty: string }[] = [
  { key: "overdue", label: "Overdue", tone: "danger", empty: "Nothing is overdue." },
  { key: "dueToday", label: "Due today", tone: "warning", empty: "Nothing is due on this day." },
  { key: "dueTomorrow", label: "Due tomorrow", tone: "neutral", empty: "Nothing is due the next day." },
];

const STATUS_COLUMN: DailyColumn = { key: "status", label: "Status now", render: (ticket) => <span className="text-xs">{ticket.status}</span> };

export function DailyDeadlinesCard({ report, className }: Readonly<{ report: DailyReport; className?: string }>) {
  const [tab, setTab] = useState<DeadlineKey>("overdue");
  const active = DEADLINE_TABS.find((candidate) => candidate.key === tab)!;
  const tickets = [...report.exceptions[tab]].sort((a, b) => (a.deadline ?? "").localeCompare(b.deadline ?? ""));
  const columns: DailyColumn[] = [
    STATUS_COLUMN,
    {
      key: "deadline",
      label: "Deadline",
      className: "text-right",
      render: (ticket) => <span className={cn("tabular-nums", tab === "overdue" && "font-medium text-red-700 dark:text-red-300")}>{formatDeadline(ticket.deadline)}</span>,
    },
  ];
  return (
    <Card className={cn("daily-deadlines-card daily-page__due-lists", className)}>
      <CardHeader className="gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <CardTitle className="text-sm">Deadlines</CardTitle>
          <DailySectionHelp topic="deadlines" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Deadline list">
          {DEADLINE_TABS.map((candidate) => {
            const selected = candidate.key === tab;
            return (
              <button
                key={candidate.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(candidate.key)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                  selected ? "border-primary/50 bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {candidate.label}
                <CountPill count={report.exceptions[candidate.key].length} tone={candidate.tone} />
              </button>
            );
          })}
        </div>
      </CardHeader>
      <CardContent>
        <DailyTicketTable tickets={tickets} columns={columns} empty={active.empty} />
      </CardContent>
    </Card>
  );
}
