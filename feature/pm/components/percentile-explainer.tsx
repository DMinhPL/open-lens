/**
 * Help-dialog content that teaches how P50 / P85 are worked out, with a fixed 10-ticket example and
 * the same rank arithmetic applied to the chart's own data. Mirrors `nearestRankPercentile`:
 * sort ascending, take the ticket at rank ceil(p × n); no interpolation between tickets.
 * The prose in step 3 and the 10.95 note describe EXAMPLE_DAYS; update them together.
 */
import { CHART_COLORS } from "@/core/colors/chart-theme";
import { nearestRankPercentile } from "@/core/domain/percentile";
import { cn } from "@/core/utils";

const EXAMPLE_DAYS = [1, 3, 2, 9, 1, 5, 7, 12, 2, 16];
const MARKERS = [
  { name: "P50", p: 0.5, color: CHART_COLORS.aqua },
  { name: "P85", p: 0.85, color: CHART_COLORS.orange },
] as const;

const rankOf = (p: number, n: number) => Math.max(1, Math.ceil(p * n));

function Step({ index, title, children }: Readonly<{ index: number; title: string; children: React.ReactNode }>) {
  return (
    <li className="percentile-explainer__step flex gap-3">
      <span className="percentile-explainer__step-index flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-foreground">
        {index}
      </span>
      <div className="percentile-explainer__step-body min-w-0 space-y-1.5">
        <p className="percentile-explainer__step-title font-medium text-foreground">{title}</p>
        {children}
      </div>
    </li>
  );
}

function Formula({ children }: Readonly<{ children: React.ReactNode }>) {
  return <code className="percentile-explainer__formula rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">{children}</code>;
}

function ExampleBars() {
  const sorted = [...EXAMPLE_DAYS].sort((a, b) => a - b);
  const longest = Math.max(...sorted);
  const markerAt = new Map(MARKERS.map((marker) => [rankOf(marker.p, sorted.length), marker]));
  return (
    <figure className="percentile-explainer__example rounded-md border p-3">
      <div className="percentile-explainer__bars flex h-28 items-end gap-1.5" role="img" aria-label={`Sorted example: ${sorted.join(", ")} days`}>
        {sorted.map((days, index) => {
          const marker = markerAt.get(index + 1);
          return (
            <div key={index} className="percentile-explainer__bar-column flex flex-1 flex-col items-center justify-end gap-1">
              {marker ? (
                <span className="percentile-explainer__bar-marker text-[10px] font-semibold" style={{ color: marker.color }}>
                  {marker.name}
                </span>
              ) : null}
              <span className={cn("percentile-explainer__bar-value text-[10px] tabular-nums font-number", marker ? "font-semibold text-foreground" : "")}>{days}</span>
              <span
                className="percentile-explainer__bar w-full rounded-t-sm"
                style={{ height: `${Math.max(4, (days / longest) * 64)}px`, backgroundColor: marker?.color ?? "var(--muted-foreground)", opacity: marker ? 1 : 0.35 }}
              />
            </div>
          );
        })}
      </div>
      <div className="percentile-explainer__ranks mt-1 flex gap-1.5 border-t pt-1">
        {sorted.map((_, index) => (
          <span key={index} className={cn("flex-1 text-center text-[10px] tabular-nums font-number", markerAt.has(index + 1) ? "font-semibold text-foreground" : "")}>
            {index + 1}
          </span>
        ))}
      </div>
      <figcaption className="percentile-explainer__example-caption mt-1.5 text-[11px]">Rank after sorting (bottom) and days per ticket (bar labels).</figcaption>
    </figure>
  );
}

export function PercentileExplainer({ values, metricLabel }: Readonly<{ values: readonly number[]; metricLabel: string }>) {
  const n = EXAMPLE_DAYS.length;
  const liveN = values.length;
  return (
    <section className="percentile-explainer space-y-3" aria-labelledby="percentile-explainer-title">
      <h3 id="percentile-explainer-title" className="percentile-explainer__title text-sm font-semibold text-foreground">
        How P50 and P85 are worked out
      </h3>
      <ol className="percentile-explainer__steps space-y-3">
        <Step index={1} title={`Measure each ticket's ${metricLabel.toLowerCase()}`}>
          <p>Elapsed days, to 0.1 day. Example with {n} finished tickets: {EXAMPLE_DAYS.join(", ")} days.</p>
        </Step>
        <Step index={2} title="Sort from shortest to longest">
          <ExampleBars />
        </Step>
        <Step index={3} title="Take the ticket at rank p × n, rounded up">
          <ul className="percentile-explainer__ranks-list space-y-1">
            {MARKERS.map((marker) => {
              const rank = rankOf(marker.p, n);
              return (
                <li key={marker.name}>
                  <span className="font-semibold" style={{ color: marker.color }}>
                    {marker.name}
                  </span>
                  : <Formula>
                    {marker.p} × {n} = {Number((marker.p * n).toFixed(2))} → {rank}
                  </Formula>{" "}
                  → ticket {rank} ={" "}
                  <span className="font-semibold text-foreground">{nearestRankPercentile(EXAMPLE_DAYS, marker.p)} days</span>
                </li>
              );
            })}
          </ul>
          <p>
            So 9 of these 10 tickets (90%, at least 85%) finished within 12 days. The answer is always a real ticket&apos;s time, so the dashed line on the
            chart sits on an actual dot.
          </p>
        </Step>
      </ol>

      {liveN > 0 ? (
        <p className="percentile-explainer__live rounded-md border px-3 py-2 text-xs">
          <span className="font-medium text-foreground">This chart, n = {liveN}:</span>{" "}
          {MARKERS.map((marker, index) => (
            <span key={marker.name}>
              {index > 0 ? " · " : ""}
              {marker.name} = ticket {rankOf(marker.p, liveN)} of {liveN} → {nearestRankPercentile(values, marker.p)} days
            </span>
          ))}
        </p>
      ) : null}

      <div className="percentile-explainer__note rounded-md bg-muted p-3 text-xs">
        <p className="font-medium text-foreground">Why not 10.95 days, as a spreadsheet gives?</p>
        <p className="mt-1">
          Excel&apos;s PERCENTILE.INC interpolates between tickets 8 and 9 (9 + 0.65 × (12 − 9) = 10.95). OpenLens uses the nearest-rank rule instead,
          everywhere P50/P85 appear (Dashboard, Flow Analytics, Quality), so the figures always agree. Decimal values come from the elapsed time itself,
          not from averaging.
        </p>
      </div>

      <div className="percentile-explainer__reading space-y-1">
        <p className="font-medium text-foreground">How to read them</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <span className="text-foreground">P50</span>: a typical ticket; half finished this fast or faster.
          </li>
          <li>
            <span className="text-foreground">P85</span>: a safer forecast. &quot;We finish 85% of tickets within P85 days.&quot;
          </li>
          <li>A wide gap between P50 and P85 means delivery is unpredictable; dots above the P85 line are the ones to look at.</li>
          <li>With only a few tickets, one slow ticket moves P85 a lot. Check n before relying on it.</li>
        </ul>
      </div>
    </section>
  );
}
