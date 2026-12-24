"use client";

import "@/core/colors/chart-setup";
import { Bar } from "react-chartjs-2";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import { useChartInk } from "@/core/colors/use-chart-colors";
import type { ThroughputPoint } from "@/core/domain/types";
import type { CoverageLabel } from "@/core/domain/coverage-label";

interface ThroughputChartProps {
  title: string;
  data: ThroughputPoint[];
  coverage?: CoverageLabel;
}

export function ThroughputChart({ title, data, coverage }: ThroughputChartProps) {
  const ink = useChartInk();
  const hasPartial = data.some((point) => point.partial);
  const chartData = {
    labels: data.map((point) => point.label),
    datasets: [
      {
        label: "Completed",
        data: data.map((point) => point.completedCount),
        // Partial weeks (cut by the range or still in progress) are drawn lighter.
        backgroundColor: data.map((point) => (point.partial ? `${CHART_COLORS.aqua}66` : CHART_COLORS.aqua)),
        borderRadius: 4,
        maxBarThickness: 40,
      },
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...ink.tooltip,
        callbacks: {
          title: (items: { dataIndex: number; label: string }[]) =>
            items.map((item) => `Week of ${item.label}${data[item.dataIndex]?.partial ? " (partial week)" : ""}`),
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: ink.text, font: { size: 11 } },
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
    <Card className="throughput-chart">
      <CardHeader className="throughput-chart__header">
        <CardTitle className="throughput-chart__title text-sm font-medium">{title}</CardTitle>
        {coverage ? <CoverageNote coverage={coverage} /> : null}
        <CardAction className="throughput-chart__help-action">
          <ChartHelpDialog
            title="Weekly throughput"
            description="Shows how many Tasks, Bugs and Feedback were completed in each calendar week."
          >
            <div className="throughput-chart__help-text space-y-2 text-sm text-muted-foreground">
              <p>
                Weeks run Monday to Sunday (Asia/Ho_Chi_Minh), the same weeks as Flow Analytics. A ticket counts in
                the week its final unbroken run of completed statuses began, from its status history (moving from
                Developed to Done does not restart it).
              </p>
              <p>
                Lighter bars are partial weeks: the selected range starts or ends mid-week, or the week is not over
                yet, so they cover fewer days.
              </p>
              <p>Throughput measures quantity; it does not show how long individual tickets took.</p>
            </div>
          </ChartHelpDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="throughput-chart__content h-64">
        {data.length === 0 ? (
          <p className="throughput-chart__empty-state text-sm text-muted-foreground">No data</p>
        ) : (
          <div className="throughput-chart__plot h-full">
            <Bar data={chartData} options={options} />
          </div>
        )}
      </CardContent>
      {hasPartial ? (
        <p className="throughput-chart__partial-note px-6 pb-4 text-xs text-muted-foreground">
          Lighter bars: partial week (cut by the range or still in progress).
        </p>
      ) : null}
    </Card>
  );
}

function CoverageNote({ coverage }: { coverage: CoverageLabel }) {
  return <p role="status" aria-label={coverage.label} className={`throughput-chart__coverage-note text-xs ${coverage.tone === "verified" ? "text-emerald-600" : coverage.tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>{coverage.label}{coverage.detail ? ` (${coverage.detail})` : ""}</p>;
}
