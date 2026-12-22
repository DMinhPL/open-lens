"use client";
import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useFilters } from "@/core/filters-context";
import { addLocalDays, formatLocalDate } from "@/core/domain/local-time";
import { useDailyReportStream } from "./use-daily-report-stream";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { flowHistoryCoverageLabel } from "@/core/domain/coverage-label";
import { StreamStatus } from "@/components/streaming/stream-status";

function TicketList({ title, tickets }: { title: string; tickets: { id: number; subject: string; assignee: string; deadlineEvidence?: string; statusAtPreviousStart?: string; statusAtStart?: string; stage?: string; daysInStage?: number }[] }) {
  return <Card className="ticket-list"><CardHeader className="ticket-list__header"><CardTitle className="ticket-list__title text-sm">{title} ({tickets.length})</CardTitle></CardHeader><CardContent className="ticket-list__content"><ul className="ticket-list__items space-y-1 text-sm">{tickets.map((t) => <li key={t.id} className="ticket-list__item"><span className="ticket-list__id font-mono text-muted-foreground">#{t.id}</span> {t.subject} <span className="ticket-list__meta text-muted-foreground">— {t.assignee || "Unassigned"}{t.deadlineEvidence ? ` · deadline: ${t.deadlineEvidence}` : ""}{t.statusAtPreviousStart ? ` · status: ${t.statusAtPreviousStart} → ${t.statusAtStart}` : ""}{t.stage ? ` · ${t.stage}, ${t.daysInStage} days in stage` : ""}</span></li>)}</ul></CardContent></Card>;
}
function Timeline({ events }: { events: NonNullable<import("@/core/domain/types").DailyReport>["timeline"] }) {
  const shown = events.slice(0, 50);
  return <details className="timeline" open><summary className="timeline__summary cursor-pointer text-sm font-medium">Movements ({events.length})</summary><ul className="timeline__list mt-2 max-h-96 space-y-1 overflow-auto text-sm">{shown.map((event) => <li key={`${event.ticketId}:${event.activityId}:${event.version}:${event.kind}`} className="timeline__event"><span className="timeline__ticket-id font-mono text-muted-foreground">#{event.ticketId}</span> {event.kind}: {event.from ?? "empty"} → {event.to ?? "empty"} <span className="timeline__meta text-muted-foreground">· {new Date(event.at).toLocaleTimeString()} · owner {event.owner}{event.actor.state === "known" ? ` · ${event.actor.name}` : ""}</span></li>)}</ul>{events.length > 50 ? <p className="timeline__footnote mt-2 text-xs text-muted-foreground">Showing first 50 movements. Use the ticket drill-down for the complete history.</p> : null}</details>;
}
export default function DailyPage() {
  const { project, projects } = useFilters();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = project === "all" ? null : Number(project);
  const today = useMemo(() => formatLocalDate(new Date()), []);
  const date = searchParams.get("date") ?? today;
  const assignee = searchParams.get("assignee");
  const navigate = (nextDate: string) => { const params = new URLSearchParams(searchParams.toString()); params.set("date", nextDate); router.push(`/pm/daily?${params.toString()}`); };
  const state = useDailyReportStream(projectId && Number.isSafeInteger(projectId) ? { projectId, date, assignee } : null);
  const report = state.report;
  if (!projectId) return <Card className="daily-page__no-project"><CardContent className="daily-page__no-project-message pt-6 text-sm text-muted-foreground">Select a specific project to view the Daily Monitor.</CardContent></Card>;
  if (state.error && !report) return <StreamStatus pageClassName="daily-page__status" {...state} initialErrorLabel="Unable to load Daily Monitor" />;
  const cards = report ? Object.values(report.kpis) : [];
  const dummyHistoryUnavailable = Boolean(report && !report.historyCoverage && !state.isLoading);
  const coverage = flowHistoryCoverageLabel(report?.historyCoverage, { loading: state.isLoading && !report });
  const displayedCoverage = dummyHistoryUnavailable ? { ...coverage, label: "Dummy data — history unavailable", detail: "Daily event metrics and historical exceptions are unavailable in dummy mode." } : coverage;
  return <div className="daily-page flex flex-col gap-6" aria-busy={state.isLoading || (!!report && !state.isComplete && !state.error)}><StreamStatus pageClassName="daily-page__status" {...state} updatingLabel="Updating daily monitor" />
    <div className="daily-page__header"><h1 className="daily-page__title text-xl font-semibold">Daily Monitor</h1><p className="daily-page__subtitle text-sm text-muted-foreground">{projects.find((p) => p.id === projectId)?.name ?? "Selected project"} · {date}{report?.isHistoricalSnapshot ? " · current status, not historical" : ""}</p><div className="daily-page__toolbar mt-3 flex flex-wrap gap-2"><button className="daily-page__nav-button daily-page__prev-day rounded border px-2 py-1 text-sm" onClick={() => navigate(formatLocalDate(addLocalDays(new Date(`${date}T00:00:00+07:00`), -1)))}>Previous day</button><button className="daily-page__nav-button daily-page__today rounded border px-2 py-1 text-sm" onClick={() => navigate(formatLocalDate(new Date()))}>Today</button><button className="daily-page__nav-button daily-page__next-day rounded border px-2 py-1 text-sm" onClick={() => navigate(formatLocalDate(addLocalDays(new Date(`${date}T00:00:00+07:00`), 1)))}>Next day</button><label className="daily-page__member-filter text-sm">Member <input className="daily-page__member-input ml-1 rounded border px-2 py-1" value={assignee ?? ""} placeholder="all" onChange={(event) => { const params = new URLSearchParams(searchParams.toString()); if (event.target.value) params.set("assignee", event.target.value); else params.delete("assignee"); router.push(`/pm/daily?${params.toString()}`); }} /></label></div></div>
    <p className="daily-page__coverage text-xs text-muted-foreground" title={displayedCoverage.detail}>{displayedCoverage.label}</p>
    {dummyHistoryUnavailable ? <p className="daily-page__history-warning text-xs text-muted-foreground">History-dependent KPIs, movements, rolling seven-day values, and newly overdue/no-movement exceptions are unavailable; no history is fabricated.</p> : null}
    {report?.notCoveredBreakdown && Object.keys(report.notCoveredBreakdown).length ? <p className="daily-page__not-covered text-xs text-muted-foreground">History unavailable: {Object.entries(report.notCoveredBreakdown).map(([key, count]) => `${count} ${key}`).join("; ")}</p> : null}
    {state.isLoading && !report ? <Skeleton className="daily-page__skeleton h-24 w-full" /> : <>
      <section className="daily-page__exceptions grid gap-4 lg:grid-cols-2"><TicketList title="Newly overdue" tickets={report?.exceptions.newlyOverdue ?? []} /><TicketList title="No status movement — not a productivity score" tickets={report?.exceptions.noStatusMovement ?? []} /></section>
      <Card className="daily-page__timeline-card"><CardContent className="daily-page__timeline-content pt-6"><Timeline events={report?.timeline ?? []} /></CardContent></Card>
      <Card className="daily-page__seven-day-card"><CardHeader className="daily-page__card-header"><CardTitle className="daily-page__card-title text-sm">Rolling seven days</CardTitle></CardHeader><CardContent className="daily-page__card-content"><div className="daily-page__seven-day-grid grid gap-2 sm:grid-cols-7">{report?.sevenDay.map((day) => <a key={day.date} href={`/pm/daily?${new URLSearchParams({ project: String(projectId), date: day.date, ...(assignee ? { assignee } : {}) }).toString()}`} className="daily-page__day-link rounded border p-2 text-xs"><div className="daily-page__day-date font-medium">{day.date}</div><div>Started {day.startedToday}</div><div>Handoffs {day.devHandoffsToday}</div><div>Returned {day.returnedToday}</div><div>Reopened {day.reopenedToday}</div><div>New overdue {day.newlyOverdue}</div><div>No movement {day.noStatusMovement}</div></a>)}</div></CardContent></Card>
      <section className="daily-page__kpi-grid grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map((card) => { const historyDependent = card.eventCount !== undefined; const value = dummyHistoryUnavailable && historyDependent ? null : card.value; const reason = dummyHistoryUnavailable && historyDependent ? "Dummy data — history unavailable" : card.unavailableReason ?? `${card.population}; ${card.asOf}`; return <Card key={card.label} className="daily-page__kpi-card"><CardHeader className="daily-page__card-header"><CardTitle className="daily-page__kpi-label text-sm">{card.label}</CardTitle></CardHeader><CardContent className="daily-page__card-content"><div className="daily-page__kpi-value text-3xl font-semibold">{value ?? "Unavailable"}</div><p className="daily-page__kpi-note text-xs text-muted-foreground">{reason}{!dummyHistoryUnavailable && card.eventCount !== undefined ? `; ${card.eventCount} events` : ""}</p></CardContent></Card>; })}</section>
      <section className="daily-page__event-lists grid gap-4 lg:grid-cols-4">{[report?.kpis.startedToday, report?.kpis.devHandoffsToday, report?.kpis.returnedToday, report?.kpis.reopenedToday].filter(Boolean).map((card) => <TicketList key={card!.label} title={`${card!.label} — ${card!.value ?? 0} tickets / ${card!.eventCount ?? 0} events`} tickets={card!.tickets.map((t) => ({ ...t, assignee: `${t.assignee || "Unassigned"}${t.actor?.state === "known" ? ` · actor: ${t.actor.name}` : ""}` }))} />)}</section>
      <section className="daily-page__due-lists grid gap-4 lg:grid-cols-3"><TicketList title="Due today" tickets={report?.exceptions.dueToday ?? []} /><TicketList title="Due tomorrow" tickets={report?.exceptions.dueTomorrow ?? []} /><TicketList title="Development overdue" tickets={report?.exceptions.overdue ?? []} /></section>
    </>}
    {state.isLoading && report ? <p className="daily-page__partial-notice text-xs text-muted-foreground">Partial results · loading {state.receivedCount} of {state.totalCount || "unknown"} work packages…</p> : null}
    {state.error && report ? <p className="daily-page__partial-error text-sm text-destructive">Partial/error state: {state.error}</p> : null}
  </div>;
}
