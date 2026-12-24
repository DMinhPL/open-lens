"use client";

import "@/core/colors/chart-setup";
import { Bar } from "react-chartjs-2";
import type { ActiveElement, ChartEvent } from "chart.js";
import { useChartInk } from "@/core/colors/use-chart-colors";
import { getTypeColor } from "@/core/colors/type-colors";
import type { TaskBugWorkloadEntry } from "@/core/domain/types";

export type WorkloadSegment = "task" | "bug" | "feedback";

interface WorkloadChartProps {
  data: TaskBugWorkloadEntry[];
  /** Called with the clicked bar and segment. When set, segments show a pointer cursor. */
  onSegmentClick?: (entry: TaskBugWorkloadEntry, segment: WorkloadSegment) => void;
}

// Dataset order below: 0 = Task, 1 = Bug, 2 = Feedback.
const SEGMENT_BY_DATASET: WorkloadSegment[] = ["task", "bug", "feedback"];

export function WorkloadChart({ data, onSegmentClick }: WorkloadChartProps) {
  const ink = useChartInk();

  const handleClick = (_event: ChartEvent, elements: ActiveElement[]) => {
    const element = elements[0];
    const entry = element ? data[element.index] : undefined;
    const segment = element ? SEGMENT_BY_DATASET[element.datasetIndex] : undefined;
    if (entry && segment && onSegmentClick) onSegmentClick(entry, segment);
  };

  const handleHover = (event: ChartEvent, elements: ActiveElement[]) => {
    const target = event.native?.target;
    if (target instanceof HTMLElement) target.style.cursor = onSegmentClick && elements.length > 0 ? "pointer" : "default";
  };

  const chartData = {
    labels: data.map((d) => d.key),
    datasets: [
      {
        label: "Task",
        data: data.map((d) => d.taskCount),
        backgroundColor: getTypeColor("Task"),
        borderRadius: 4,
        maxBarThickness: 36,
      },
      {
        label: "Bug",
        data: data.map((d) => d.bugCount),
        backgroundColor: getTypeColor("Bug"),
        borderRadius: 4,
        maxBarThickness: 36,
      },
      {
        label: "Feedback",
        data: data.map((d) => d.feedbackCount),
        backgroundColor: getTypeColor("Feedback"),
        borderRadius: 4,
        maxBarThickness: 36,
      },
    ],
  };

  const options = {
    indexAxis: "y" as const,
    responsive: true,
    maintainAspectRatio: false,
    onClick: handleClick,
    onHover: handleHover,
    plugins: {
      legend: {
        display: true,
        position: "bottom" as const,
        labels: { color: ink.text, boxWidth: 12, font: { size: 11 } },
      },
      tooltip: ink.tooltip,
    },
    scales: {
      x: {
        stacked: true,
        beginAtZero: true,
        ticks: { color: ink.text, font: { size: 11 }, precision: 0 },
        grid: { color: ink.grid },
        border: { display: false },
      },
      y: {
        stacked: true,
        grid: { display: false },
        ticks: { color: ink.text, font: { size: 12 } },
        border: { color: ink.baseline },
      },
    },
  };

  const height = Math.max(160, data.length * 40);

  return (
    <div className="workload-chart" style={{ height }}>
      {data.length === 0 ? (
        <p className="workload-chart__empty text-sm text-muted-foreground">No data</p>
      ) : (
        <Bar className="workload-chart__canvas" data={chartData} options={options} />
      )}
    </div>
  );
}
