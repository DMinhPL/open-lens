"use client";

import "@/core/colors/chart-setup";
import { Bar } from "react-chartjs-2";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useChartInk } from "@/core/colors/use-chart-colors";
import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { TypeThroughput } from "@/core/domain/types";
import type { CoverageLabel } from "@/core/domain/coverage-label";

interface TypeThroughputChartProps {
  title: string;
  data: TypeThroughput[];
  coverage?: CoverageLabel;
}

export function TypeThroughputChart({ title, data, coverage }: TypeThroughputChartProps) {
  const ink = useChartInk();

  const chartData = {
    labels: data.map((d) => d.type),
    datasets: [
      {
        label: "Created",
        data: data.map((d) => d.created),
        backgroundColor: CHART_COLORS.blue,
        borderRadius: 4,
        maxBarThickness: 32,
      },
      {
        label: "Completed",
        data: data.map((d) => d.completed),
        backgroundColor: CHART_COLORS.aqua,
        borderRadius: 4,
        maxBarThickness: 32,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "bottom" as const,
        labels: { color: ink.text, boxWidth: 12, font: { size: 11 } },
      },
      tooltip: ink.tooltip,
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
    <Card className="type-throughput-chart">
      <CardHeader className="type-throughput-chart__header">
        <CardTitle className="type-throughput-chart__title text-sm font-medium">{title}</CardTitle>
        {coverage ? <CoverageNote coverage={coverage} /> : null}
        <CardAction className="type-throughput-chart__help-action">
          <ChartHelpDialog
            title="Created versus completed by type"
            description="Compares incoming and finished tickets for each type during the selected date range."
          >
            <p className="type-throughput-chart__help-text text-sm text-muted-foreground">
              When Created is higher than Completed, that type&apos;s queue may be growing. When
              Completed is higher, the team is reducing existing work. The two counts refer
              to events in the date range, so completed tickets may have been created earlier.
            </p>
          </ChartHelpDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="type-throughput-chart__content h-64">
        {data.length === 0 ? (
          <p className="type-throughput-chart__empty-state text-sm text-muted-foreground">No data</p>
        ) : (
          <Bar data={chartData} options={options} />
        )}
      </CardContent>
    </Card>
  );
}

function CoverageNote({ coverage }: { coverage: CoverageLabel }) {
  return <p role="status" aria-label={coverage.label} className={`type-throughput-chart__coverage-note text-xs ${coverage.tone === "verified" ? "text-emerald-600" : coverage.tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>{coverage.label}{coverage.detail ? ` (${coverage.detail})` : ""}</p>;
}
