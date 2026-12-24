"use client";

import "@/core/colors/chart-setup";
import { Line } from "react-chartjs-2";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useChartInk } from "@/core/colors/use-chart-colors";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { BurnupPoint } from "@/core/domain/types";
import { formatLocalDate } from "@/core/domain/local-time";
import type { CoverageLabel } from "@/core/domain/coverage-label";

interface BurnupChartProps {
  title: string;
  data: BurnupPoint[];
  coverage?: CoverageLabel;
}

export function BurnupChart({ title, data, coverage }: BurnupChartProps) {
  const ink = useChartInk();
  const scopeColor = CHART_COLORS.yellow;
  const today = formatLocalDate(new Date());
  const isToday = (point: BurnupPoint | undefined) => Boolean(point && formatLocalDate(new Date(point.date)) === today);

  const chartData = {
    labels: data.map((d) => d.label),
    datasets: [
      {
        label: "Total scope",
        data: data.map((d) => d.total),
        borderColor: scopeColor,
        backgroundColor: "transparent",
        borderDash: [6, 4],
        pointRadius: 0,
        borderWidth: 2,
        stepped: true,
      },
      {
        label: "Completed",
        data: data.map((d) => d.completed),
        borderColor: CHART_COLORS.aqua,
        backgroundColor: `${CHART_COLORS.aqua}26`,
        pointBackgroundColor: CHART_COLORS.aqua,
        pointRadius: 2,
        borderWidth: 2,
        fill: true,
        stepped: true,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index" as const, intersect: false },
    plugins: {
      legend: {
        position: "bottom" as const,
        labels: { color: ink.text, boxWidth: 12, font: { size: 11 } },
      },
      tooltip: {
        ...ink.tooltip,
        callbacks: {
          title: (items: { dataIndex: number; label: string }[]) =>
            items.slice(0, 1).map((item) => `${item.label}${isToday(data[item.dataIndex]) ? " (today, so far)" : ""}`),
          footer: (items: { dataIndex: number }[]) => {
            const point = data[items[0]?.dataIndex ?? -1];
            if (!point) return "";
            const remaining = point.total - point.completed;
            const share = point.total > 0 ? Math.round((point.completed / point.total) * 100) : 0;
            return `Remaining: ${remaining} · ${share}% of scope completed`;
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: ink.text, font: { size: 11 }, maxRotation: 0, autoSkip: true },
        border: { color: ink.baseline },
      },
      y: {
        beginAtZero: true,
        ticks: { color: ink.text, font: { size: 11 }, precision: 0 },
        grid: { color: ink.grid },
        border: { display: false },
      },
    },
  };

  return (
    <Card className="burnup-chart">
      <CardHeader className="burnup-chart__header">
        <CardTitle className="burnup-chart__title text-sm font-medium">{title}</CardTitle>
        {coverage ? <CoverageNote coverage={coverage} /> : null}
        <CardAction className="burnup-chart__help-action">
          <ChartHelpDialog
            title="Task, Bug and Feedback burnup"
            description="Compares cumulative completed work with the total Task, Bug and Feedback scope."
          >
            <div className="burnup-chart__help-body space-y-2 text-sm text-muted-foreground">
              <p><strong className="burnup-chart__help-term text-foreground">Total scope</strong> increases when Tasks, Bugs or Feedback are added.</p>
              <p><strong className="burnup-chart__help-term text-foreground">Completed</strong> is how many of those tickets were in a completed status (Developed, Done, Confirmed or Closed) at the end of each day. It drops if a ticket is reopened.</p>
              <p>The gap between the lines is remaining scope. A narrowing gap indicates convergence toward completion.</p>
              <p>Each point is the end of that day, from status history. The last point is today, so it is still partial.</p>
            </div>
          </ChartHelpDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="burnup-chart__content h-64">
        {data.length === 0 ? (
          <p className="burnup-chart__empty-state text-sm text-muted-foreground">No data</p>
        ) : (
          <Line data={chartData} options={options} />
        )}
      </CardContent>
    </Card>
  );
}

function CoverageNote({ coverage }: { coverage: CoverageLabel }) {
  return <p role="status" aria-label={coverage.label} className={`burnup-chart__coverage-note text-xs ${coverage.tone === "verified" ? "text-emerald-600" : coverage.tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>{coverage.label}{coverage.detail ? ` (${coverage.detail})` : ""}</p>;
}
