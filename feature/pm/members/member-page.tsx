"use client";
import { useMode } from "@/core/mode-context";
import { useFilters } from "@/core/filters-context";
import { useMemberReportStream } from "./use-member-report-stream";
import { MemberTicketsDialog, type MemberTicketsSelection } from "@/feature/pm/components/member-tickets-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useState } from "react";

export default function MemberPage({ member }: { member: string }) {
  const { mode } = useMode(); const { project, projects, dateRange } = useFilters(); const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);
  const projectId = project === "all" ? null : Number(project); const query = mode === "manager" && projectId && projectId > 0 ? { projectId, member, range: dateRange } : null;
  const state = useMemberReportStream(query); const report = state.report;
  if (mode !== "manager") return <Card><CardContent className="pt-6" role="alert">Member detail is available only in Manager mode.</CardContent></Card>;
  if (!projectId || !Number.isSafeInteger(projectId) || projectId <= 0) return <Card><CardContent className="pt-6" role="alert">Select a project to view member detail.</CardContent></Card>;
  if (state.error && !report) return <Card><CardContent className="pt-6" role="alert">Member not found or unavailable: {state.error}</CardContent></Card>;
  const flow = report?.flow;
  const unit = (value: string, population: string) => <p className="text-xs text-muted-foreground">Unit: {value}; population: {population}; window: {dateRange.from} to {dateRange.to}.</p>;
  const agingTickets = flow?.aging.filter((ticket) => ticket.assignee === member) ?? [];
  return <div className="flex flex-col gap-4">
    <div><h1 className="text-xl font-semibold">Member detail: {member}</h1><p className="text-sm text-muted-foreground">{projects.find((item) => item.id === projectId)?.name ?? "Selected project"}</p></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Card><CardHeader><CardTitle className="text-sm">Current WIP</CardTitle></CardHeader><CardContent><div className="text-3xl font-semibold">{flow?.currentWip ?? "Loading..."}</div>{unit("tickets", "Task/Bug")}</CardContent></Card>
      <Card><CardHeader><CardTitle className="text-sm">Aging (7 / 14 days)</CardTitle></CardHeader><CardContent><div className="text-3xl font-semibold">{agingTickets.filter((x) => (x.stageAgeDays ?? 0) >= 14).length} / {agingTickets.filter((x) => (x.stageAgeDays ?? 0) >= 7 && (x.stageAgeDays ?? 0) < 14).length}</div>{unit("tickets", "Task/Bug")}</CardContent></Card>
      <Card><CardHeader><CardTitle className="text-sm">Cycle time P50 / P85 / n</CardTitle></CardHeader><CardContent><div className="text-3xl font-semibold">{percentile(flow?.cycleTime.map((x) => x.cycleTimeDays) ?? [], .5) ?? "—"} / {percentile(flow?.cycleTime.map((x) => x.cycleTimeDays) ?? [], .85) ?? "—"} / {flow?.cycleTime.length ?? 0}</div>{unit("days", "Task/Bug")}</CardContent></Card>
      <Card><CardHeader><CardTitle className="text-sm">Throughput</CardTitle></CardHeader><CardContent><div className="text-3xl font-semibold">{report?.throughput.total ?? "Loading..."}</div>{unit("completed tickets", "Task/Bug; owner at event")}</CardContent></Card>
    </div>
    <Card><CardHeader><CardTitle className="text-sm">Stage age and time in Pending</CardTitle></CardHeader><CardContent>{unit("days", "Task/Bug")}<div className="mt-2 grid gap-2 sm:grid-cols-2">{(flow?.timeInStatus.filter((item) => item.type === "Task" || item.type === "Bug") ?? []).map((item) => <div key={`${item.type}-${item.stage}`} className="rounded border p-2 text-sm">{item.type} · {item.stage}: P50 {item.medianDays ?? "—"}, P85 {item.p85Days ?? "—"}, n {item.n}</div>)}</div><p className="mt-2 text-xs text-muted-foreground">Start not observed: {flow?.startNotObserved ?? "—"} tickets excluded from observed aging.</p></CardContent></Card>
    <Card><CardHeader><CardTitle className="text-sm">Throughput by week</CardTitle></CardHeader><CardContent>{unit("completed tickets", "Task/Bug; owner at event")}{(report?.throughput.weekly ?? []).map((week) => <button key={week.date} className="mr-2 mt-2 rounded border px-3 py-2 text-sm" onClick={() => setSelection({ memberName: member, columnLabel: `Throughput ${week.label}`, tickets: week.items.map((item) => ({ id: item.id, subject: item.subject, type: item.type, status: "completed", deadline: null, typeColumn: item.type.toLowerCase() as "task" | "bug", statusColumn: "done", overdue: false })) })}>{week.label}: {week.count}</button>)}</CardContent></Card>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="text-sm">On-time development delivery</CardTitle></CardHeader><CardContent>{unit("on-time / eligible tickets", "Task/Bug; owner at dev-complete event")}<p>Baseline: {report?.delivery?.baseline.unavailable ? "unavailable" : `${report?.delivery?.baseline.onTime ?? 0} / ${report?.delivery?.baseline.n ?? 0}`}</p><p>On-time vs current deadline (proxy): {report?.delivery?.proxy.unavailable ? "unavailable" : `${report?.delivery?.proxy.onTime ?? 0} / ${report?.delivery?.proxy.n ?? 0}`}</p><p className="text-xs text-muted-foreground">No deadline excluded: {report?.delivery?.noDeadlineExcluded ?? "-"}</p></CardContent></Card>
      <Card><CardHeader><CardTitle className="text-sm">Deadline slippage</CardTitle></CardHeader><CardContent>{unit("items; calendar days", "Task/Bug with original and current deadline")}<p>Slipped items: {report?.delivery?.slippage.slippedItems ?? "-"}; median slip: {report?.delivery?.slippage.medianSlipDays ?? "-"} days</p></CardContent></Card>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle className="text-sm">Quality cohorts</CardTitle></CardHeader><CardContent>{unit("tickets", "Owner at QC event")}<p>First-pass: {report?.quality?.firstPass.pass ?? 0} pass / {report?.quality?.firstPass.n ?? 0} (n&lt;5 low confidence)</p><p>Rework: {report?.quality?.rework.returned ?? 0} / {report?.quality?.rework.n ?? 0}</p><p>Reopen: {report?.quality?.reopen.reopened ?? 0} / {report?.quality?.reopen.n ?? 0}</p><p className="text-xs text-muted-foreground">{report?.quality?.confirmedDefect.reason ?? "Confirmed defect rate unavailable."}</p></CardContent></Card>
    </div>
    {(report?.unavailable ?? []).map((item) => <Card key={item.label}><CardHeader><CardTitle className="text-sm">{item.label}</CardTitle></CardHeader><CardContent>{unit("unavailable", "Task/Bug")}{item.reason}</CardContent></Card>)}
    <MemberTicketsDialog selection={selection} onClose={() => setSelection(null)} />
  </div>;
}

function percentile(values: number[], p: number): number | null { if (!values.length) return null; const sorted = [...values].sort((a, b) => a - b); return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? null; }
