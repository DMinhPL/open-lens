/** Describes the population, time basis, and provenance of a reporting result. */
export interface ReportingContext {
  instanceUrl: string;
  projectId: number;
  visiblePopulation: {
    note: "scoped-to-current-credentials";
    coverage: "complete" | "partial" | "unknown";
  };
  timezone: "Asia/Ho_Chi_Minh";
  asOf: string;
  range?: { from: string; to: string };
  populationKind: "snapshot" | "event";
  provenance: "live-api" | "dummy-data";
  mappingVersion: string;
}
