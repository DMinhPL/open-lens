"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { History } from "lucide-react";
import { useFilters } from "@/core/filters-context";
import { formatLocalDate } from "@/core/domain/local-time";
import { useDailyReportStream } from "./use-daily-report-stream";
import { HistoryUnavailableNotice, ReportNotice } from "@/feature/pm/components/report-notices";
import { Skeleton } from "@/components/ui/skeleton";
import { flowHistoryCoverageLabel } from "@/core/domain/coverage-label";
import { StreamStatus } from "@/components/streaming/stream-status";
import { MemberTicketsDialog, type MemberTicketsSelection } from "@/feature/pm/components/member-tickets-dialog";
import type { ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { DailyToolbar } from "./components/daily-toolbar";
import { DailyActivityCard, DailySnapshotCard } from "./components/daily-kpi-cards";
import { DailyAttentionCards, DailyDeadlinesCard } from "./components/daily-lists";
import { DailyMovementsCard, DailySevenDayCard } from "./components/daily-history-cards";

export default function DailyPage() {
  const { project } = useFilters();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = project === "all" ? null : Number(project);
  const today = useMemo(() => formatLocalDate(new Date()), []);
  const date = searchParams.get("date") ?? today;
  const assignee = searchParams.get("assignee");
  const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);
  const updateParams = (change: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(searchParams.toString());
    change(params);
    router.push(`/pm/daily?${params.toString()}`);
  };
  const state = useDailyReportStream(projectId && Number.isSafeInteger(projectId) ? { projectId, date, assignee } : null);
  const report = state.report;
  // Subjects (for the movements timeline) and current assignees (for the tickets dialog), from every ticket list the report carries.
  const { subjects, assignees } = useMemo(() => {
    const subjectById = new Map<number, string>();
    const assigneeById = new Map<number, string>();
    if (!report) return { subjects: subjectById, assignees: assigneeById };
    const lists = [...Object.values(report.kpis).map((kpi) => kpi.tickets), report.exceptions.newlyOverdue, report.exceptions.noStatusMovement, report.exceptions.overdue];
    for (const list of lists)
      for (const ticket of list) {
        subjectById.set(ticket.id, ticket.subject);
        assigneeById.set(ticket.id, ticket.assignee);
      }
    return { subjects: subjectById, assignees: assigneeById };
  }, [report]);

  if (!projectId)
    return (
      <ReportNotice className="daily-page__no-project">Select a specific project to view the Daily Monitor.</ReportNotice>
    );
  if (state.error && !report) return <StreamStatus pageClassName="daily-page__status" {...state} initialErrorLabel="Unable to load Daily Monitor" />;

  const historyUnavailable = Boolean(report && !report.historyCoverage && !state.isLoading);
  const coverage = flowHistoryCoverageLabel(report?.historyCoverage, { loading: state.isLoading && !report });
  const notCovered = report?.notCoveredBreakdown ? Object.entries(report.notCoveredBreakdown) : [];
  const notCoveredTotal = notCovered.reduce((sum, [, count]) => sum + count, 0);
  const showTickets: ShowTickets = (title, context, tickets, eventLabel) => setSelection({ memberName: title, columnLabel: context, tickets, eventLabel, assigneeById: assignees });
  const setDate = (next: string) => updateParams((params) => params.set("date", next));

  return (
    <div className="daily-page flex flex-col gap-6" aria-busy={state.isLoading || (!!report && !state.isComplete && !state.error)}>
      <StreamStatus pageClassName="daily-page__status" {...state} updatingLabel="Updating daily monitor" />
      <div className="daily-page__header flex flex-col gap-3">
        <DailyToolbar
          date={date}
          today={today}
          assignee={assignee}
          members={report?.members ?? []}
          onDateChange={setDate}
          onAssigneeChange={(next) =>
            updateParams((params) => {
              if (next) params.set("assignee", next);
              else params.delete("assignee");
            })
          }
        />
      </div>
      <p className="daily-page__coverage text-xs text-muted-foreground" title={coverage.detail}>
        {historyUnavailable ? "Dummy data — history unavailable" : coverage.label}
        {!historyUnavailable && notCoveredTotal > 0 ? (
          <span title={notCovered.map(([key, count]) => `${count} ${key.replaceAll("|", " · ")}`).join("\n")}> · {notCoveredTotal} Task/Bug/Feedback without status history</span>
        ) : null}
      </p>
      {historyUnavailable ? (
        <HistoryUnavailableNotice className="daily-page__history-warning">Activity, movements, the 7-day view and the newly overdue / no movement lists need it. Nothing is made up to fill them.</HistoryUnavailableNotice>
      ) : report?.isHistoricalSnapshot ? (
        <div className="daily-page__past-day flex items-center gap-2 rounded-lg border bg-muted/30 px-4 py-2 text-xs text-muted-foreground">
          <History className="size-4 shrink-0" aria-hidden />
          Viewing a past day. Activity and movements are for that day; the work snapshot and deadlines use the current status.
        </div>
      ) : null}
      {!report ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="daily-page__skeleton h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : (
        <>
          <section className="daily-page__kpi-grid grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <DailySnapshotCard report={report} onShowTickets={showTickets} />
            <DailyActivityCard report={report} historyUnavailable={historyUnavailable} onShowTickets={showTickets} />
          </section>
          {historyUnavailable ? null : <DailyAttentionCards report={report} />}
          <section className="grid gap-4 lg:grid-cols-2">
            <DailyDeadlinesCard report={report} />
            <DailySevenDayCard days={report.sevenDay} selectedDate={report.selectedDate} historyUnavailable={historyUnavailable} onSelectDay={setDate} />
          </section>
          <DailyMovementsCard events={report.timeline} subjects={subjects} historyUnavailable={historyUnavailable} />
        </>
      )}
      {state.isLoading && report ? (
        <p className="daily-page__partial-notice text-xs text-muted-foreground">
          Partial results · loading {state.receivedCount} of {state.totalCount || "unknown"} work packages…
        </p>
      ) : null}
      {state.error && report ? <p className="daily-page__partial-error text-sm text-destructive">Partial/error state: {state.error}</p> : null}
      <MemberTicketsDialog
        selection={selection}
        onClose={() => setSelection(null)}
        description="Tickets behind the selected number. Select a ticket number or subject to open it in OpenProject."
      />
    </div>
  );
}
