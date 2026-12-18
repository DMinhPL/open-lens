import type { FlowHistoryCoverage } from "@/core/domain/types";

export type CoverageTone = "verified" | "partial" | "estimated" | "error";

export interface CoverageLabel {
  label: string;
  tone: CoverageTone;
  detail?: string;
}

export function flowHistoryCoverageLabel(
  coverage: FlowHistoryCoverage | null | undefined,
  options: { loading?: boolean } = {},
): CoverageLabel {
  if (options.loading) return { label: "Loading history…", tone: "partial" };
  if (!coverage) return { label: "History unavailable — estimated", tone: "estimated" };
  if (coverage.loaded === 0 && (coverage.failed > 0 || coverage.terminal === "error")) {
    return { label: "History failed — estimated", tone: "error" };
  }
  if (coverage.unsupported > 0 || coverage.terminal === "unsupported") {
    return { label: "History unavailable — estimated", tone: "estimated" };
  }
  if (coverage.denied > 0 || coverage.failed > 0) {
    return {
      label: `History partial: ${coverage.loaded}/${coverage.total} tickets`,
      tone: "partial",
      detail: `${coverage.denied > 0 ? `${coverage.denied} denied` : ""}${coverage.failed > 0 ? `${coverage.denied > 0 ? ", " : ""}${coverage.failed} failed` : ""}${coverage.partial > 0 ? `, ${coverage.partial} not loaded` : ""}`,
    };
  }
  if (coverage.empty > 0) {
    return {
      label: `History empty: ${coverage.complete}/${coverage.total} tickets`,
      tone: "partial",
      detail: `${coverage.empty} empty history response${coverage.empty === 1 ? "" : "s"}`,
    };
  }
  if (coverage.terminal === "partial" || coverage.partial > 0 || coverage.aborted > 0) {
    const details = [
      coverage.failed > 0 ? `${coverage.failed} failed` : "",
      coverage.aborted > 0 ? `${coverage.aborted} aborted` : "",
      coverage.partial > 0 ? `${coverage.partial} not loaded` : "",
    ].filter(Boolean);
    return {
      label: `History partial: ${coverage.loaded}/${coverage.total} tickets`,
      tone: "partial",
      detail: details.join(", "),
    };
  }
  if (coverage.total === 0) return { label: "History: no Task/Bug tickets", tone: "verified" };
  return { label: `History: ${coverage.loaded}/${coverage.total} tickets`, tone: "verified" };
}

export function completionFallbackLabel(count: number): CoverageLabel | null {
  return count > 0 ? { label: `${count} completion dates estimated`, tone: "estimated" } : null;
}
