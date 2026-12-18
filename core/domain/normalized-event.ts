import type { PrincipalRef } from "@/core/domain/identity";

export type EventKind = "status" | "assignee" | "deadline" | "comment" | "system" | "other";

export interface NormalizedEvent {
  activityId: number;
  version: number;
  wpId: number;
  occurredAt: string;
  kind: EventKind;
  before: string | null;
  after: string | null;
  actor: PrincipalRef;
  provenance: { source: "activity-raw-text"; mappingVersion: string };
  deadlineField?: "releaseDev" | "dueDate";
  deadlineUncertain?: boolean;
}

export type DiagnosticKind =
  | "unsupported-locale"
  | "unmapped-status"
  | "version-gap"
  | "missing-initial-state"
  | "duplicate-dropped"
  | "unparsed-activity";

export interface CoverageDiagnostic {
  kind: DiagnosticKind;
  wpId: number;
  detail: string;
}

export interface NormalizationResult {
  events: NormalizedEvent[];
  diagnostics: CoverageDiagnostic[];
}
