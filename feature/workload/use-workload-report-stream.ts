"use client";
import type { FlowReport } from "@/core/domain/flow-report";
import type { ExtendedWorkloadReport } from "@/core/domain/workload-report";
import { useSseStream } from "@/core/streaming/use-sse-stream";
export interface WorkloadReportPayload { workload: ExtendedWorkloadReport; flow: FlowReport; }
export function useWorkloadReportStream(projectId: number | null) { const url = projectId ? `/api/openproject/workload-report-stream?projectId=${projectId}` : null; const { data, ...progress } = useSseStream<WorkloadReportPayload>(url); return { report: data, ...progress }; }
