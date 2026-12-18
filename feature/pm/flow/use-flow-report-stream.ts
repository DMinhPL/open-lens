"use client";
import type { DateRange } from "@/core/domain/types";
import type { FlowReport } from "@/core/domain/flow-report";
import { useSseStream } from "@/core/streaming/use-sse-stream";
export function useFlowReportStream(query: { projectId: number; range: DateRange } | null) { const url = query ? `/api/openproject/flow-report-stream?projectId=${query.projectId}&from=${query.range.from}&to=${query.range.to}` : null; const { data, ...progress } = useSseStream<FlowReport>(url); return { report: data, ...progress }; }
