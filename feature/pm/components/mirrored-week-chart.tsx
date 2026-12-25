"use client";

/**
 * A weekly mirrored column chart: one stack rises above the axis, another hangs below it, with an
 * optional pill on top of each week (e.g. the net change). Used by Flow balance (arrivals vs
 * departures) and Quality (Bugs created vs resolved).
 *
 * The whole week column is the hover/focus target: GSAP grows that week's thin segments to a
 * clickable size and the segment counts fade in, while the other weeks dim. Every segment is a
 * button that calls `onSelect`.
 */
import { useRef } from "react";
import { gsap, MOTION_REDUCED, useGSAP } from "@/core/motion/gsap";
import { cn } from "@/core/utils";

export interface MirroredSegment {
  /** Series key passed back to `onSelect`. */
  key: string;
  label: string;
  count: number;
  color: string;
  /** Drawn paler (e.g. Cancelled). */
  dim?: boolean;
  /** Extra tooltip text after the count. */
  detail?: string;
}

export interface MirroredWeek {
  /** Unique key passed back to `onSelect` (the week's ISO date). */
  key: string;
  /** Week start, ISO; drives the axis label. */
  date: string;
  partial: boolean;
  /** Stacked bottom-up from the axis. */
  top: MirroredSegment[];
  /** Stacked top-down from the axis. */
  bottom: MirroredSegment[];
  pill?: { text: string; tone: "up" | "down" | "flat"; title: string };
}

export interface MirroredLegendItem {
  label: string;
  color: string;
  hint?: string;
  dim?: boolean;
}

/** Height in px of each half of a column (above and below the axis). */
const HALF_HEIGHT = 88;
/** A non-empty segment is never thinner than this, so 1 ticket stays visible. */
const SEGMENT_MIN_HEIGHT = 3;
/** While its week is hovered or focused, each segment grows to at least this: big enough to click and fit its count. */
const SEGMENT_FOCUS_HEIGHT = 20;
const DIM_OPACITY = 0.55;
const PILL_HEIGHT = 22;

/**
 * Focused heights for one half of a week: every segment reaches SEGMENT_FOCUS_HEIGHT, and if that
 * overflows the half, the taller segments give the room back in proportion. Up to four segments fit
 * a half (4 × 20 < 88).
 */
export function focusHeights(natural: readonly number[]): number[] {
  const target = natural.map((height) => Math.max(height, SEGMENT_FOCUS_HEIGHT));
  const excess = target.reduce((sum, height) => sum + height, 0) - HALF_HEIGHT;
  if (excess <= 0) return target;
  const reducible = target.reduce((sum, height) => sum + (height - SEGMENT_FOCUS_HEIGHT), 0);
  return target.map((height) => (reducible > 0 ? height - (excess * (height - SEGMENT_FOCUS_HEIGHT)) / reducible : height));
}

export function weekAxisLabel(date: string): string {
  return new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const PILL_TONE = {
  up: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  down: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  flat: "text-muted-foreground",
} as const;

export function MirroredWeekChart({
  weeks,
  onSelect,
  topCaption,
  bottomCaption,
  topLegend,
  bottomLegend,
}: Readonly<{
  weeks: MirroredWeek[];
  onSelect: (weekKey: string, segmentKey: string) => void;
  topCaption: string;
  bottomCaption: string;
  topLegend: MirroredLegendItem[];
  bottomLegend: MirroredLegendItem[];
}>) {
  const columnsRef = useRef<HTMLDivElement>(null);
  const { contextSafe } = useGSAP({ scope: columnsRef });
  /** Grows (or restores) one week's segments; `data-focused` fades their counts in via CSS. */
  const focusWeek = contextSafe((week: HTMLElement, focused: boolean) => {
    const reduced = window.matchMedia(MOTION_REDUCED).matches;
    week.toggleAttribute("data-focused", focused);
    week.querySelectorAll<HTMLElement>(".mirrored-week-chart__segment").forEach((segment) => {
      const height = Number(focused ? segment.dataset.focusHeight : segment.dataset.height);
      gsap.to(segment, { height, duration: reduced ? 0 : focused ? 0.28 : 0.2, ease: focused ? "back.out(1.6)" : "power2.out", overwrite: "auto" });
    });
  });

  const stackTotal = (segments: MirroredSegment[]) => segments.reduce((sum, segment) => sum + segment.count, 0);
  const scale = Math.max(1, ...weeks.flatMap((week) => [stackTotal(week.top), stackTotal(week.bottom)]));
  const labelEvery = weeks.length > 16 ? 2 : 1;
  const hasPills = weeks.some((week) => week.pill);

  /** One half of a week: each non-empty segment with its resting and focused height. */
  const half = (week: MirroredWeek, segments: MirroredSegment[]) => {
    const present = segments.filter((segment) => segment.count > 0);
    const natural = present.map((segment) => Math.max(SEGMENT_MIN_HEIGHT, (segment.count / scale) * HALF_HEIGHT));
    const focused = focusHeights(natural);
    return present.map((segment, index) => {
      const tooltip = `Week of ${weekAxisLabel(week.date)} · ${segment.label}: ${segment.count}${segment.detail ? ` (${segment.detail})` : ""}`;
      return (
        <button
          key={segment.key}
          type="button"
          onClick={() => onSelect(week.key, segment.key)}
          title={tooltip}
          aria-label={`${tooltip}. Show tickets.`}
          data-height={natural[index]}
          data-focus-height={focused[index]}
          className={cn(
            "mirrored-week-chart__segment relative flex w-full shrink-0 items-center justify-center overflow-hidden rounded-none transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            `mirrored-week-chart__segment--${segment.key}`,
          )}
          style={{ height: `${natural[index]}px`, backgroundColor: segment.color, opacity: segment.dim ? DIM_OPACITY : 1 }}
        >
          {/* Hidden by default; shown only while its week is hovered or focused. */}
          <span
            aria-hidden
            className="mirrored-week-chart__segment-count pointer-events-none text-[10px] font-semibold leading-none text-white tabular-nums font-number opacity-0 transition-opacity duration-150 group-data-focused/week:opacity-100 group-data-focused/week:delay-100 motion-reduce:transition-none"
          >
            {segment.count}
          </span>
        </button>
      );
    });
  };

  const legend = (caption: string, items: MirroredLegendItem[], captionClassName?: string) => (
    <>
      <span className={cn("font-medium text-foreground", captionClassName)}>{caption}</span>
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5" title={item.hint}>
          <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: item.color, opacity: item.dim ? DIM_OPACITY : 1 }} />
          {item.label}
        </span>
      ))}
    </>
  );

  return (
    <div className="mirrored-week-chart">
      {weeks.length === 0 ? (
        <p className="mirrored-week-chart__empty rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">No weeks in the selected range.</p>
      ) : (
        <div className="mirrored-week-chart__scroll overflow-x-auto pb-1">
          <div ref={columnsRef} className="mirrored-week-chart__columns group/columns relative flex min-w-full gap-1.5" style={{ minWidth: `${weeks.length * 30}px` }}>
            {/* The axis between the two stacks. */}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-foreground/25" style={{ top: `${(hasPills ? PILL_HEIGHT : 0) + HALF_HEIGHT}px` }} />
            {weeks.map((week, index) => (
              <div
                key={week.key}
                // The whole column is the hover target, so even a 1-ticket segment is easy to reach.
                onMouseEnter={(event) => focusWeek(event.currentTarget, true)}
                onMouseLeave={(event) => focusWeek(event.currentTarget, false)}
                onFocus={(event) => focusWeek(event.currentTarget, true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) focusWeek(event.currentTarget, false);
                }}
                className={cn(
                  "mirrored-week-chart__week group/week flex min-w-0 flex-1 flex-col items-center transition-opacity duration-200 group-hover/columns:opacity-40 hover:opacity-100! focus-within:opacity-100!",
                  week.partial && "mirrored-week-chart__week--partial opacity-55",
                )}
              >
                {hasPills ? (
                  <span
                    className={cn("mirrored-week-chart__pill mb-1 h-4.5 rounded px-1 text-[10px] font-semibold leading-4.5 tabular-nums font-number", PILL_TONE[week.pill?.tone ?? "flat"])}
                    title={week.pill?.title}
                  >
                    {week.pill?.text ?? ""}
                  </span>
                ) : null}
                {/* Each half is anchored to the axis; only its outer end is rounded. */}
                <div className="mirrored-week-chart__top flex w-full max-w-9 flex-col justify-end" style={{ height: `${HALF_HEIGHT}px` }}>
                  <div className="flex flex-col-reverse overflow-hidden rounded-t-[3px]">{half(week, week.top)}</div>
                </div>
                <div className="mirrored-week-chart__bottom flex w-full max-w-9 flex-col justify-start" style={{ height: `${HALF_HEIGHT}px` }}>
                  <div className="flex flex-col overflow-hidden rounded-b-[3px]">{half(week, week.bottom)}</div>
                </div>
                <span className={cn("mirrored-week-chart__label mt-1.5 whitespace-nowrap text-[10px] text-muted-foreground", index % labelEvery !== 0 && "invisible")}>
                  {weekAxisLabel(week.date)}
                  {week.partial ? "*" : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="mirrored-week-chart__legend mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {legend(topCaption, topLegend)}
        {legend(bottomCaption, bottomLegend, "ml-2")}
        {weeks.some((week) => week.partial) ? <span className="ml-auto">* partial week</span> : null}
      </div>
    </div>
  );
}
