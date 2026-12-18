"use client";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFilters } from "@/core/filters-context";
import { flowHistoryCoverageLabel } from "@/core/domain/coverage-label";
import { useQualityReportStream } from "./use-quality-report-stream";
import { MemberTicketsDialog, type MemberTicketsSelection } from "@/feature/pm/components/member-tickets-dialog";

const WINDOW = "Selected date range; weeks use Asia/Ho_Chi_Minh local half-open boundaries";

function PendingCard({ title, reason }: { title: string; reason: string }) {
  return <Card><CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader><CardContent><div className="font-semibold">unavailable — pending</div><p className="mt-1 text-xs text-muted-foreground">Unit: metric; population: Task/Bug (User Story not covered); time window: {WINDOW}. {reason}</p></CardContent></Card>;
}

function UnavailableCard({ title, reason }: { title: string; reason: string }) {
  return <Card><CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader><CardContent><div className="font-semibold">unavailable — no data</div><p className="mt-1 text-xs text-muted-foreground">Unit: metric; population: Bug; time window: {WINDOW}. {reason}</p></CardContent></Card>;
}

function DecisionCard({ title, summary, onSelect }: { title: string; summary: import("@/core/domain/types").QualityDecisionSummary; onSelect: (tickets: import("@/core/domain/types").MemberTicketRef[], label: string) => void }) {
  return <Card><CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader><CardContent><p className="mb-2 text-xs text-muted-foreground">First QC decision after first QC entry. Developed → In Reviewed is a re-check, not a decision.</p>{summary.decidedCount ? <><p className="font-semibold">Pass {summary.passRatePercent?.toFixed(1)}% ({summary.passCount}/{summary.decidedCount}) · Return {summary.returnRatePercent?.toFixed(1)}% ({summary.returnCount}/{summary.decidedCount})</p><p className="text-xs text-muted-foreground">No decision: {summary.noDecisionCount}; immature: {summary.immatureCount}</p><div className="mt-2 flex gap-2"><button className="rounded border px-2 py-1 text-xs" onClick={() => onSelect(summary.passTickets, "First-pass")}>Pass drill-down</button><button className="rounded border px-2 py-1 text-xs" onClick={() => onSelect(summary.returnTickets, "Return")}>Return drill-down</button></div></> : <p className="font-semibold">unavailable — no QC decisions (n=0)</p>}</CardContent></Card>;
}

export default function QualityPage() {
  const { project, projects, dateRange } = useFilters();
  const projectId = project === "all" ? null : Number(project);
  const state = useQualityReportStream(projectId && Number.isSafeInteger(projectId) ? { projectId, range: dateRange } : null);
  const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);
  const report = state.report;
  if (!projectId) return <Card><CardContent className="pt-6 text-sm text-muted-foreground">Select a specific project to view Quality Analytics.</CardContent></Card>;
  if (state.error && !report) return <p className="text-sm text-destructive">Unable to load Quality Analytics: {state.error}</p>;
  const coverage = flowHistoryCoverageLabel(report?.historyCoverage, { loading: state.isLoading && !report });
  const historyUnavailable = Boolean(report?.historyCoverage && report.historyCoverage.total > 0 && report.historyCoverage.loaded === 0);
  const projectName = projects.find((candidate) => candidate.id === projectId)?.name ?? "Selected project";
  return <div className="flex flex-col gap-6">
    {historyUnavailable ? <Card><CardContent className="pt-6 text-sm">Dummy data / history unavailable: history-dependent quality metrics may not be computed; no history-derived zeroes should be interpreted as observed quality.</CardContent></Card> : null}
    <div><h1 className="text-xl font-semibold">Quality Analytics</h1><p className="text-sm text-muted-foreground">{projectName} · {dateRange.from} → {dateRange.to}</p><p className="text-xs text-muted-foreground">{coverage.label}{coverage.detail ? ` (${coverage.detail})` : ""}</p></div>
    <section className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="text-sm">Weekly Bug inflow</CardTitle></CardHeader><CardContent><p className="mb-3 text-xs text-muted-foreground">Unit: Bugs created; population: Bug (Task and User Story not covered); time window: {WINDOW}.</p>{state.isLoading && !report ? <p className="text-sm text-muted-foreground">Loading…</p> : report?.bugInflow.length ? <div className="grid gap-2">{report.bugInflow.map((bucket) => <button key={bucket.date} className="flex justify-between rounded border p-2 text-left text-sm" onClick={() => setSelection({ memberName: bucket.label, columnLabel: "Bug inflow", tickets: bucket.tickets })}><span>{bucket.label}</span><span className="font-semibold">{bucket.count} Bugs</span></button>)}</div> : <p className="text-sm text-muted-foreground">No Bug data in this window.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle className="text-sm">Current Bug backlog by priority</CardTitle></CardHeader><CardContent><p className="mb-3 text-xs text-muted-foreground">Unit: unfinished Bugs; population: Bug (Task and User Story not covered); time window: current snapshot as of stream completion.</p>{state.isLoading && !report ? <p className="text-sm text-muted-foreground">Loading…</p> : report?.bugBacklog.length ? <div className="grid gap-2">{report.bugBacklog.map((bucket) => <button key={bucket.key} className="flex justify-between rounded border p-2 text-left text-sm" onClick={() => setSelection({ memberName: bucket.key, columnLabel: "Bug backlog", tickets: bucket.tickets })}><span>{bucket.key}</span><span className="font-semibold">{bucket.count} Bugs</span></button>)}<p className="text-xs text-muted-foreground">Total unfinished Bugs: {report.unfinishedBugCount}; drill-down rows equal each count.</p></div> : <p className="text-sm text-muted-foreground">No unfinished Bugs in this snapshot.</p>}</CardContent></Card>
    </section>
    <section className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="text-sm">Resolved Bugs and time</CardTitle></CardHeader><CardContent><p className="mb-2 text-xs text-muted-foreground">Weekly resolved Bugs; observed completion. n &lt; 5 is low confidence.</p>{report ? <><p className="font-semibold">{report.resolvedBugCount} resolved Bugs</p><p className="text-sm">Lead P50/P85: {report.resolutionLeadTime.p50Days ?? "—"}/{report.resolutionLeadTime.p85Days ?? "—"} days (n={report.resolutionLeadTime.n})</p><p className="text-sm">Cycle P50/P85: {report.cycleTime.p50Days ?? "—"}/{report.cycleTime.p85Days ?? "—"} days (n={report.cycleTime.n}; excluded: {report.cycleTime.excludedStartNotObserved})</p></> : <p>Loading…</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle className="text-sm">Reopen rate</CardTitle></CardHeader><CardContent><p className="mb-2 text-xs text-muted-foreground">Completed → non-completed within 14 days; first completion transition in range. Developed → In Reviewed is not a reopen.</p>{report ? report.reopen.ratePercent === null ? <p className="font-semibold">unavailable — no mature completed cohort (immature: {report.reopen.immatureCount})</p> : <><p className="font-semibold">Rate {report.reopen.ratePercent.toFixed(1)}% ({report.reopen.reopenedCount}/{report.reopen.matureCount})</p><button className="mt-2 rounded border px-2 py-1 text-sm" onClick={() => setSelection({ memberName: "Reopened", columnLabel: "Reopen items", tickets: report.reopen.reopenedTickets })}>View reopened items</button></> : <p>Loading…</p>}</CardContent></Card>
      {report ? <><DecisionCard title="First-pass acceptance — Tasks" summary={report.firstPass.byType[0]!} onSelect={(tickets, label) => setSelection({ memberName: "Tasks", columnLabel: label, tickets })} /><DecisionCard title="First-pass acceptance — Bugs" summary={report.firstPass.byType[1]!} onSelect={(tickets, label) => setSelection({ memberName: "Bugs", columnLabel: label, tickets })} /></> : <><PendingCard title="First-pass acceptance" reason="Loading QC decisions." /><PendingCard title="Reopen rate" reason="Loading completion history." /></>}
    </section>
    <section className="grid gap-4 lg:grid-cols-3"><UnavailableCard title="Confirmed defect rate" reason="No Bug → originating ticket link is available." /><UnavailableCard title="Escaped defect rate" reason="Environment is filled on 0/88 Bugs." /><UnavailableCard title="Rework effort ratio" reason="Logged hours have no rework classification." /></section>
    {state.isLoading && report ? <p className="text-xs text-muted-foreground">Partial data — more work packages or history are loading.</p> : null}
    <MemberTicketsDialog selection={selection} onClose={() => setSelection(null)} description="Bugs counted in the selected Quality Analytics bucket." />
  </div>;
}
