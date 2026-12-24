/**
 * Describes one streamed report: which SSE route serves it, how a page's query becomes that
 * route's URL, and how long a cached copy stays fresh. Feature hooks define one each and pass it
 * to `useReportStream` (`./use-report-stream.ts`); the shared RTK Query endpoint does the rest.
 *
 *   export const flowReportStream = defineReportStream<FlowReport, FlowReportStreamQuery>({
 *     path: "/api/openproject/flow-report-stream",
 *     params: (q) => ({ projectId: q.projectId, from: q.range.from, to: q.range.to }),
 *     freshForSeconds: 300,
 *   });
 */

/** Query-string values; `null`/`undefined` params are left out of the URL. */
type ParamValue = string | number | boolean | null | undefined;

export interface ReportStreamDescriptor<TData, TQuery> {
  /** Builds the stream URL for a page query. The URL is also the report's cache identity. */
  url: (query: TQuery) => string;
  /**
   * How long a cached report is shown without restreaming when a page mounts or its query
   * changes back. Older copies are still shown immediately, while a fresh stream runs.
   */
  freshForSeconds: number;
  /** Type-only marker so `useReportStream` can infer the report type; never set at runtime. */
  readonly __data?: TData;
}

export function defineReportStream<TData, TQuery>(config: {
  path: string;
  params: (query: TQuery) => Record<string, ParamValue>;
  freshForSeconds: number;
}): ReportStreamDescriptor<TData, TQuery> {
  return {
    url: (query) => {
      const search = new URLSearchParams();
      for (const [name, value] of Object.entries(config.params(query))) {
        if (value !== null && value !== undefined && value !== "") search.set(name, String(value));
      }
      const queryString = search.toString();
      return queryString ? `${config.path}?${queryString}` : config.path;
    },
    freshForSeconds: config.freshForSeconds,
  };
}
