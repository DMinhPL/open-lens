"use client";

import { useState } from "react";
import "@/core/colors/chart-setup";
import type { ChartOptions } from "chart.js";
import { Scatter } from "react-chartjs-2";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import { useChartInk } from "@/core/colors/use-chart-colors";
import type { CycleTimePoint } from "@/core/domain/types";
import type { CoverageLabel } from "@/core/domain/coverage-label";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";

interface CycleTimeChartProps {
  title: string;
  data: CycleTimePoint[];
  coverage?: CoverageLabel;
  metric?: "lead" | "cycle";
  excludedCount?: number;
}

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function CycleTimeChart({ title, data, coverage, metric = "lead", excludedCount = 0 }: CycleTimeChartProps) {
  const metricLabel = metric === "lead" ? "Lead time" : "Cycle time";
  const ink = useChartInk();
  const { settings } = useOpSettings();
  const [selectedPoints, setSelectedPoints] = useState<CycleTimePoint[] | null>(null);
  const percentile = (values: number[], p: number) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] : null; };
  const values = data.map((point) => point.cycleTimeDays);
  const p50 = percentile(values, 0.5);
  const p85 = percentile(values, 0.85);
  const chartData = {
    datasets: [
      {
        label: metricLabel,
        data: data.map((point) => ({
          x: new Date(point.completedDate).getTime(),
          y: point.cycleTimeDays,
        })),
        backgroundColor: CHART_COLORS.purple,
        borderColor: CHART_COLORS.purple,
        pointRadius: 4,
        pointHoverRadius: 6,
      },
      ...(metric === "cycle" && data.length ? [
        { label: `P50 (${p50}d)`, data: [{ x: new Date(data[0].completedDate).getTime(), y: p50! }, { x: new Date(data[data.length - 1].completedDate).getTime(), y: p50! }], borderColor: CHART_COLORS.aqua, borderDash: [5, 5], pointRadius: 0, showLine: true },
        { label: `P85 (${p85}d)`, data: [{ x: new Date(data[0].completedDate).getTime(), y: p85! }, { x: new Date(data[data.length - 1].completedDate).getTime(), y: p85! }], borderColor: CHART_COLORS.orange, borderDash: [5, 5], pointRadius: 0, showLine: true },
      ] : []),
    ],
  };
  const options: ChartOptions<"scatter"> = {
    responsive: true,
    maintainAspectRatio: false,
    onClick: (_event, elements) => {
      const points = elements.map((el) => data[el.index]).filter((point): point is CycleTimePoint => Boolean(point));
      if (points.length) setSelectedPoints(points);
    },
    onHover: (event, elements) => {
      if (event.native?.target instanceof HTMLElement) {
        event.native.target.style.cursor = elements.length ? "pointer" : "default";
      }
    },
    plugins: {
      legend: { display: metric === "cycle" },
      tooltip: {
        ...ink.tooltip,
        callbacks: {
          title: () => [],
          label: (item) => {
            const point = data[item.dataIndex];
            const completedAt = item.parsed.x;
            const completedLabel = completedAt === null ? "Unknown date" : DATE_FORMATTER.format(completedAt);
            return `${point?.label ?? "Unknown ticket"} · ${item.parsed.y ?? 0} days · ${completedLabel}`;
          },
        },
      },
    },
    scales: {
      x: {
        type: "linear" as const,
        grid: { display: false },
        ticks: {
          color: ink.text,
          font: { size: 11 },
          callback: (value: string | number) => DATE_FORMATTER.format(Number(value)),
        },
        border: { color: ink.baseline },
        title: { display: true, text: "Completed", color: ink.text },
      },
      y: {
        beginAtZero: true,
        ticks: { color: ink.text, font: { size: 11 } },
        grid: { color: ink.grid },
        border: { display: false },
        title: { display: true, text: "Days", color: ink.text },
      },
    },
  };
  return (
    <Card className="cycle-time-chart">
      <CardHeader className="cycle-time-chart__header">
        <CardTitle className="cycle-time-chart__title text-sm font-medium">{title}</CardTitle>
        {coverage ? <CoverageNote coverage={coverage} /> : null}
        <CardDescription className="cycle-time-chart__description">
          Approximate: creation to close, not time-in-status.
        </CardDescription>
        <CardAction className="cycle-time-chart__help-action">
          <ChartHelpDialog
            title={`Task and Bug ${metricLabel.toLowerCase()}`}
            description={`Plots each completed Task or Bug by completion date and ${metricLabel.toLowerCase()}.`}
          >
            <div className="cycle-time-chart__help-body space-y-2 text-sm text-muted-foreground">
              <p>Each point is one ticket. Higher points took more calendar days.</p>
              <p>Look for clusters and high outliers to understand typical delivery time and unusually slow work. Select a point to inspect its ticket details.</p>
              <p className="cycle-time-chart__help-note rounded-md bg-muted p-3 text-xs">{metric === "lead" ? "Lead time uses creation-to-close duration." : "Cycle time = first In Progress → start of the final completed run; reopened time included; each ticket counted once."}</p>
            </div>
          </ChartHelpDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="cycle-time-chart__content h-64">
        {data.length === 0 ? (
          <p className="cycle-time-chart__empty-state text-sm text-muted-foreground">No data</p>
        ) : (
          <div className="cycle-time-chart__plot h-full">
            <Scatter data={chartData} options={options} />
          </div>
        )}
      </CardContent>
      {metric === "cycle" && data.length ? <p className="cycle-time-chart__percentiles px-6 pb-3 text-xs text-muted-foreground">P50 {p50} days · P85 {p85} days · n={data.length} per selected range</p> : null}
      {excludedCount > 0 ? <p className="cycle-time-chart__excluded-note px-6 pb-3 text-xs text-muted-foreground">{excludedCount} without observed start</p> : null}

      <Dialog open={selectedPoints !== null} onOpenChange={(open) => !open && setSelectedPoints(null)}>
        <DialogContent className="cycle-time-chart__ticket-dialog sm:max-w-lg">
          {selectedPoints && (
            <>
              <DialogHeader className="cycle-time-chart__ticket-dialog-header">
                <DialogTitle className="cycle-time-chart__ticket-dialog-title">
                  {selectedPoints.length === 1 ? "Ticket detail" : `${selectedPoints.length} tickets at this point`}
                </DialogTitle>
                <DialogDescription className="cycle-time-chart__ticket-dialog-description">{metricLabel}</DialogDescription>
              </DialogHeader>
              <div className="cycle-time-chart__ticket-list -mx-1 max-h-96 space-y-3 overflow-y-auto px-1">
                {selectedPoints.map((point) => (
                  <div key={point.id} className="cycle-time-chart__ticket rounded-md border p-3">
                    <div className="cycle-time-chart__ticket-header flex items-start justify-between gap-2">
                      <p className="cycle-time-chart__ticket-title text-sm font-medium">{point.label}</p>
                      <Button className="cycle-time-chart__ticket-link" asChild size="sm" variant="outline">
                        <a
                          href={getWorkPackageUrl(settings?.instanceUrl, point.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open
                        </a>
                      </Button>
                    </div>
                    <p className="cycle-time-chart__ticket-meta mb-2 text-xs text-muted-foreground">
                      {point.type}
                      {point.statusLabel ? ` · ${point.statusLabel}` : ""} · #{point.id}
                    </p>
                    <dl className="cycle-time-chart__ticket-details grid grid-cols-2 gap-1 text-sm">
                      <dt className="cycle-time-chart__ticket-detail-label text-muted-foreground">Project</dt>
                      <dd className="cycle-time-chart__ticket-detail-value">{point.project}</dd>
                      <dt className="cycle-time-chart__ticket-detail-label text-muted-foreground">Assignee</dt>
                      <dd className="cycle-time-chart__ticket-detail-value">{point.assignee || "Unassigned"}</dd>
                      <dt className="cycle-time-chart__ticket-detail-label text-muted-foreground">Created</dt>
                      <dd className="cycle-time-chart__ticket-detail-value">{FULL_DATE_FORMATTER.format(new Date(point.createdAt))}</dd>
                      <dt className="cycle-time-chart__ticket-detail-label text-muted-foreground">Completed</dt>
                      <dd className="cycle-time-chart__ticket-detail-value">{FULL_DATE_FORMATTER.format(new Date(point.completedDate))}</dd>
                      <dt className="cycle-time-chart__ticket-detail-label text-muted-foreground">{metricLabel}</dt>
                      <dd className="cycle-time-chart__ticket-detail-value">{point.cycleTimeDays} days</dd>
                    </dl>
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function CoverageNote({ coverage }: { coverage: CoverageLabel }) {
  return <p role="status" aria-label={coverage.label} className={`cycle-time-chart__coverage-note text-xs ${coverage.tone === "verified" ? "text-emerald-600" : coverage.tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>{coverage.label}{coverage.detail ? ` (${coverage.detail})` : ""}</p>;
}
