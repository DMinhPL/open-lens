"use client";

import "@/core/colors/chart-setup";
import { Line } from "react-chartjs-2";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useChartInk } from "@/core/colors/use-chart-colors";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { TrendPoint } from "@/core/domain/types";
import type { CoverageLabel } from "@/core/domain/coverage-label";

interface TrendChartProps {
  title: string;
  data: TrendPoint[];
  coverage?: CoverageLabel;
}

export function TrendChart({ title, data, coverage }: TrendChartProps) {
  const ink = useChartInk();
  const hasPartial = data.some((d) => d.partial);

  const chartData = {
    labels: data.map((d) => d.label),
    datasets: [
      {
        label: "Completed",
        data: data.map((d) => d.completed),
        borderColor: CHART_COLORS.blue,
        backgroundColor: `${CHART_COLORS.blue}26`,
        // Partial periods (clipped by the range or still in progress) get a hollow point and a dashed segment.
        pointBackgroundColor: data.map((d) => (d.partial ? ink.surface : CHART_COLORS.blue)),
        pointBorderColor: CHART_COLORS.blue,
        pointRadius: 3,
        borderWidth: 2,
        fill: true,
        tension: 0,
        segment: {
          borderDash: (context: { p0DataIndex: number; p1DataIndex: number }) =>
            data[context.p0DataIndex]?.partial || data[context.p1DataIndex]?.partial ? [4, 4] : undefined,
        },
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
            items.map((item) => `${item.label}${data[item.dataIndex]?.partial ? " (partial period)" : ""}`),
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
    <Card className="trend-chart">
      <CardHeader className="trend-chart__header">
        <CardTitle className="trend-chart__title text-sm font-medium">{title}</CardTitle>
        {coverage ? <CoverageNote coverage={coverage} /> : null}
        <CardAction className="trend-chart__help-action">
          <ChartHelpDialog
            title="Completion trend"
            description="Shows how many tickets were completed in each time bucket."
          >
            <div className="trend-chart__help-text space-y-2 text-sm text-muted-foreground">
              <p>
                Counts tickets of every type whose current status is completed (Developed, Done, Confirmed or
                Closed), placed in the period they were completed. The bucket is weekly (Monday start), monthly
                or quarterly depending on the length of the selected range.
              </p>
              <p>
                The completion date is the start of the ticket&apos;s final unbroken run of completed statuses, read
                from its status history (moving from Developed to Done does not restart it). Without history it falls
                back to the closed date, or the last update. Hollow points and dashed lines mark a
                partial period: cut by the selected range, or not over yet.
              </p>
              <p>This chart measures output volume, not how long each ticket took.</p>
            </div>
          </ChartHelpDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="trend-chart__content h-64">
        <Line data={chartData} options={options} />
      </CardContent>
      {hasPartial ? (
        <p className="trend-chart__partial-note px-6 pb-4 text-xs text-muted-foreground">
          Hollow points: partial period (cut by the range or still in progress).
        </p>
      ) : null}
    </Card>
  );
}

function CoverageNote({ coverage }: { coverage: CoverageLabel }) {
  return <p role="status" aria-label={coverage.label} className={`trend-chart__coverage-note text-xs ${coverage.tone === "verified" ? "text-emerald-600" : coverage.tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>{coverage.label}{coverage.detail ? ` (${coverage.detail})` : ""}</p>;
}
