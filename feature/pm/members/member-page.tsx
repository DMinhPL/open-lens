"use client";
import { useMode } from "@/core/mode-context";
import { nearestRankPercentile } from "@/core/domain/percentile";
import { useFilters } from "@/core/filters-context";
import { useMemberReportStream } from "./use-member-report-stream";
import { MemberTicketsDialog, type MemberTicketsSelection } from "@/feature/pm/components/member-tickets-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useState } from "react";
import { StreamStatus } from "@/components/streaming/stream-status";
import { formatDeliveryRate } from "@/core/domain/delivery-report";
import { SectionSkeleton } from "@/feature/pm/components/section-skeleton";
import { ReportNotice } from "@/feature/pm/components/report-notices";

export default function MemberPage({ member }: { member: string }) {
  const { mode } = useMode(); const { project, projects, dateRange } = useFilters(); const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);
  const projectId = project === "all" ? null : Number(project); const query = mode === "manager" && projectId && projectId > 0 ? { projectId, member, range: dateRange } : null;
  const state = useMemberReportStream(query); const report = state.report;
  if (mode !== "manager") return <ReportNotice className="member-page__notice">Member detail is available only in Manager mode.</ReportNotice>;
  if (!projectId || !Number.isSafeInteger(projectId) || projectId <= 0) return <ReportNotice className="member-page__notice">Select a project to view member detail.</ReportNotice>;
  if (state.error && !report) return <StreamStatus pageClassName="member-page__status" {...state} initialErrorLabel="Member not found or unavailable" />;
  const flow = report?.flow;
  const unit = (value: string, population: string) => <p className="member-page__unit text-xs text-muted-foreground">Unit: {value}; population: {population}; window: {dateRange.from} to {dateRange.to}.</p>;
  const agingTickets = flow?.aging.filter((ticket) => ticket.assignee === member) ?? [];
  const header = <div className="member-page__header"><h1 className="member-page__title text-xl font-semibold">Member detail: {member}</h1><p className="member-page__project-name text-sm text-muted-foreground">{projects.find((item) => item.id === projectId)?.name ?? "Selected project"}</p></div>;
  // Nothing streamed yet: skeletons in the page's shape, not "Loading..." text or zeros.
  if (!report) return <div className="member-page flex flex-col gap-4" aria-busy="true"><StreamStatus pageClassName="member-page__status" {...state} updatingLabel="Updating member detail" />
    {header}
    <div className="member-page__stats grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{["WIP", "aging", "cycle time", "throughput"].map((label) => <SectionSkeleton key={label} body="stat" label={`Loading ${label}`} />)}</div>
    <SectionSkeleton body="panels" rows={3} label="Loading stage age and time in Pending" />
    <SectionSkeleton body="rows" rows={3} label="Loading throughput by week" />
    <div className="member-page__section-grid grid gap-4 lg:grid-cols-2"><SectionSkeleton body="rows" rows={2} label="Loading on-time delivery" /><SectionSkeleton body="rows" rows={2} label="Loading deadline slippage" /></div>
    <div className="member-page__section-grid grid gap-4 lg:grid-cols-2"><SectionSkeleton body="rows" rows={2} label="Loading quality cohorts" /></div>
  </div>;
  return <div className="member-page flex flex-col gap-4" aria-busy={state.isLoading || (!!report && !state.isComplete && !state.error)}><StreamStatus pageClassName="member-page__status" {...state} updatingLabel="Updating member detail" />
    {header}
    <div className="member-page__stats grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Current WIP</CardTitle></CardHeader><CardContent className="member-page__card-content"><div className="member-page__stat-value text-3xl font-semibold">{flow?.currentWip ?? "Loading..."}</div>{unit("tickets", "Task/Bug")}</CardContent></Card>
      <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Aging (7 / 14 days)</CardTitle></CardHeader><CardContent className="member-page__card-content"><div className="member-page__stat-value text-3xl font-semibold">{agingTickets.filter((x) => (x.stageAgeDays ?? 0) >= 14).length} / {agingTickets.filter((x) => (x.stageAgeDays ?? 0) >= 7 && (x.stageAgeDays ?? 0) < 14).length}</div>{unit("tickets", "Task/Bug")}</CardContent></Card>
      <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Cycle time P50 / P85 / n</CardTitle></CardHeader><CardContent className="member-page__card-content"><div className="member-page__stat-value text-3xl font-semibold">{percentile(flow?.cycleTime.map((x) => x.cycleTimeDays) ?? [], .5) ?? "—"} / {percentile(flow?.cycleTime.map((x) => x.cycleTimeDays) ?? [], .85) ?? "—"} / {flow?.cycleTime.length ?? 0}</div>{unit("days", "Task/Bug")}</CardContent></Card>
      <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Throughput</CardTitle></CardHeader><CardContent className="member-page__card-content"><div className="member-page__stat-value text-3xl font-semibold">{report?.throughput.total ?? "Loading..."}</div>{unit("completed tickets", "Task/Bug; owner at event")}</CardContent></Card>
    </div>
    <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Stage age and time in Pending</CardTitle></CardHeader><CardContent className="member-page__card-content">{unit("days", "Task/Bug")}<div className="member-page__stage-list mt-2 grid gap-2 sm:grid-cols-2">{(flow?.timeInStatus.filter((item) => item.type === "Task" || item.type === "Bug") ?? []).map((item) => <div key={`${item.type}-${item.stage}`} className="member-page__stage-item rounded border p-2 text-sm">{item.type} · {item.stage}: P50 {item.medianDays ?? "—"}, P85 {item.p85Days ?? "—"}, n {item.n}</div>)}</div><p className="member-page__note mt-2 text-xs text-muted-foreground">Start not observed: {flow?.startNotObserved ?? "—"} tickets excluded from observed aging.</p></CardContent></Card>
    <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Throughput by week</CardTitle></CardHeader><CardContent className="member-page__card-content">{unit("completed tickets", "Task/Bug; owner at event")}{(report?.throughput.weekly ?? []).map((week) => <button key={week.date} className="member-page__week-button mr-2 mt-2 rounded border px-3 py-2 text-sm" onClick={() => setSelection({ memberName: member, columnLabel: `Throughput ${week.label}`, tickets: week.items.map((item) => ({ id: item.id, subject: item.subject, type: item.type, status: "completed", deadline: null, typeColumn: item.type.toLowerCase() as "task" | "bug", statusColumn: "done", overdue: false })) })}>{week.label}: {week.count}</button>)}</CardContent></Card>
    <div className="member-page__section-grid grid gap-4 lg:grid-cols-2">
      <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">On-time development delivery</CardTitle></CardHeader><CardContent className="member-page__card-content">{unit("on-time / eligible tickets", "Task/Bug; owner at dev-complete event")}<p>Baseline: {formatDeliveryRate(report?.delivery?.baseline)}</p><p>On-time vs current deadline (proxy): {formatDeliveryRate(report?.delivery?.proxy)}</p><p className="member-page__note text-xs text-muted-foreground">No deadline excluded: {report?.delivery?.noDeadlineExcluded ?? "-"}</p></CardContent></Card>
      <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Deadline slippage</CardTitle></CardHeader><CardContent className="member-page__card-content">{unit("items; calendar days", "Task/Bug with original and current deadline")}<p>Slipped items: {report?.delivery?.slippage.slippedItems ?? "-"}; median slip: {report?.delivery?.slippage.medianSlipDays ?? "-"} days</p></CardContent></Card>
    </div>
    <div className="member-page__section-grid grid gap-4 lg:grid-cols-2">
      <Card className="member-page__card"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">Quality cohorts</CardTitle></CardHeader><CardContent className="member-page__card-content">{unit("tickets", "Owner at QC event")}<p>First-pass: {report?.quality?.firstPass.pass ?? 0} pass / {report?.quality?.firstPass.n ?? 0} (n&lt;5 low confidence)</p><p>Rework: {report?.quality?.rework.returned ?? 0} / {report?.quality?.rework.n ?? 0}</p><p>Reopen: {report?.quality?.reopen.reopened ?? 0} / {report?.quality?.reopen.n ?? 0}</p><p className="member-page__note text-xs text-muted-foreground">{report?.quality?.confirmedDefect.reason ?? "Confirmed defect rate unavailable."}</p></CardContent></Card>
    </div>
    {(report?.unavailable ?? []).map((item) => <Card key={item.label} className="member-page__card member-page__card--unavailable"><CardHeader className="member-page__card-header"><CardTitle className="member-page__card-title text-sm">{item.label}</CardTitle></CardHeader><CardContent className="member-page__card-content">{unit("unavailable", "Task/Bug")}{item.reason}</CardContent></Card>)}
    <MemberTicketsDialog selection={selection} onClose={() => setSelection(null)} />
  </div>;
}

const percentile = nearestRankPercentile;
