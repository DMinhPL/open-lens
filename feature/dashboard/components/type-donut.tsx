"use client";

import "@/core/colors/chart-setup";
import { Doughnut } from "react-chartjs-2";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { slicePercent } from "@/feature/dashboard/components/donut-percent";
import { useChartInk } from "@/core/colors/use-chart-colors";
import { getTypeColor } from "@/core/colors/type-colors";
import type { TypeBreakdown } from "@/core/domain/types";

interface TypeDonutProps {
  data: TypeBreakdown[];
  /** When the snapshot was taken; shown under the title. */
  asOf?: string;
}

export function TypeDonut({ data, asOf }: TypeDonutProps) {
  const ink = useChartInk();
  const filtered = data.filter((d) => d.count > 0);
  const total = filtered.reduce((sum, d) => sum + d.count, 0);

  const chartData = {
    labels: filtered.map((d) => d.type),
    datasets: [
      {
        data: filtered.map((d) => d.count),
        backgroundColor: filtered.map((d) => getTypeColor(d.type)),
        borderColor: ink.surface,
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "65%",
    plugins: {
      legend: {
        position: "bottom" as const,
        labels: { color: ink.text, boxWidth: 12, font: { size: 12 } },
      },
      tooltip: {
        ...ink.tooltip,
        callbacks: {
          label: (item: { label: string; parsed: number }) => `${item.label}: ${item.parsed} of ${total} (${slicePercent(item.parsed, total)})`,
        },
      },
    },
  };

  return (
    <Card className="type-donut">
      <CardHeader className="type-donut__header">
        <CardTitle className="type-donut__title text-sm font-medium">Ticket type overview</CardTitle>
        <CardDescription className="type-donut__summary text-xs">
          {total} tickets · current snapshot{asOf ? `, as of ${new Date(asOf).toLocaleString()}` : ""}
        </CardDescription>
        <CardAction className="type-donut__help-action">
          <ChartHelpDialog
            title="Ticket type overview"
            description="Shows how the tickets are divided by type, as a current snapshot."
          >
            <p className="type-donut__help-text text-sm text-muted-foreground">
              Each slice represents a ticket type such as Task, Bug, or User Story; hover a slice for its
              count and share of the total. This is a current snapshot: the date range does not change it.
            </p>
          </ChartHelpDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="type-donut__content h-64">
        {filtered.length === 0 ? (
          <p className="type-donut__empty-state text-sm text-muted-foreground">No data</p>
        ) : (
          <Doughnut data={chartData} options={options} />
        )}
      </CardContent>
    </Card>
  );
}
