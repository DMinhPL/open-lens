"use client";

/**
 * The Story Map's top level (spec D37, D41): a reactor core holding the whole project's charge, wired to every
 * Epic battery. Energy pulses run along each cable from the battery up into the core in that Epic's charge colour
 * whenever the battery holds any charge (above 0%, full included, where the cable also glows bright green); a 0%
 * Epic's cable stays dim and still, and an N/A Epic (no eligible work) has a dead cable with no glow. The core pulses brighter and faster the closer the project is
 * to full. Cables are measured from the real layout, so they follow the grid as it reflows. Reduced motion
 * stops the flow and the pulse.
 */
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import type { StoryBox, StoryMapGroup, StoryMapSummary } from "@/core/domain/story-map";
import { cn } from "@/core/utils";
import { StoryBattery } from "./story-battery";
import { chargeColor, IncompleteMark, percentLabel } from "./story-parts";

interface Cable {
  key: string;
  d: string;
  color: string;
  /** "dead": N/A Epic, no glow; "empty": 0%, dim glow; "charged": above 0%; "full": 100%, bright glow. */
  charge: "dead" | "empty" | "charged" | "full";
  /** Energy pulses toward the core while the battery holds any charge (above 0%, D41). */
  flowing: boolean;
}

interface StoryPowerGridProps {
  /** Shown under the reactor core. */
  projectName: string;
  epics: readonly StoryMapGroup[];
  work: StoryMapSummary["work"];
  onOpen: (box: StoryBox, source: HTMLElement) => void;
  loading: boolean;
  isMatched: (group: StoryMapGroup) => boolean;
  matchesInside: (group: StoryMapGroup) => number;
}

export function StoryPowerGrid({ projectName, epics, work, onOpen, loading, isMatched, matchesInside }: Readonly<StoryPowerGridProps>) {
  const gridRef = useRef<HTMLDivElement>(null);
  const coreRef = useRef<HTMLDivElement>(null);
  const [cables, setCables] = useState<Cable[]>([]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const layoutKey = epics.map((group) => `${group.key}:${group.epic.progressPercent}`).join("|");

  // Route a cable from the core's base to each battery's top terminal; re-measured whenever the layout moves.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const core = coreRef.current;
    if (!grid || !core) return;
    const measure = () => {
      const origin = grid.getBoundingClientRect();
      const coreRect = core.getBoundingClientRect();
      const startX = coreRect.left + coreRect.width / 2 - origin.left;
      const startY = coreRect.bottom - origin.top - 6;
      const next: Cable[] = [];
      for (const item of grid.querySelectorAll<HTMLElement>("[data-epic-slot]")) {
        const cap = item.querySelector<HTMLElement>("[data-battery-cap]");
        if (!cap) continue;
        const capRect = cap.getBoundingClientRect();
        const endX = capRect.left + capRect.width / 2 - origin.left;
        const endY = capRect.top - origin.top;
        const bend = Math.max(24, (endY - startY) * 0.55);
        const percent = Number(item.dataset.percent);
        const hasCharge = item.dataset.percent !== "";
        next.push({
          key: item.dataset.epicSlot ?? String(next.length),
          d: `M ${startX} ${startY} C ${startX} ${startY + bend}, ${endX} ${endY - bend}, ${endX} ${endY}`,
          color: (hasCharge ? chargeColor(percent) : null) ?? "#71717a",
          charge: !hasCharge ? "dead" : percent === 100 ? "full" : percent > 0 ? "charged" : "empty",
          flowing: hasCharge && percent > 0,
        });
      }
      setCables(next);
      setSize({ width: origin.width, height: origin.height });
    };
    // ResizeObserver reports once on observe, so this also takes the first measurement.
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    for (const item of grid.querySelectorAll("[data-epic-slot]")) observer.observe(item);
    return () => observer.disconnect();
  }, [layoutKey]);

  return (
    <div ref={gridRef} className="story-power-grid relative flex flex-col items-center gap-10 rounded-xl border bg-card/60 p-4 pt-6">
      <svg aria-hidden className="story-power-grid__cables pointer-events-none absolute inset-0" width={size.width} height={size.height}>
        {cables.map((cable) => (
          <g key={cable.key}>
            <path d={cable.d} fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-zinc-400/40 dark:stroke-zinc-600/50" />
            {cable.charge === "dead" ? null : (
              <path d={cable.d} fill="none" strokeWidth="2" strokeLinecap="round" stroke={cable.color} opacity={cable.charge === "full" ? 0.9 : cable.charge === "empty" ? 0.2 : 0.35} style={{ filter: `drop-shadow(0 0 3px ${cable.color})` }} />
            )}
            {cable.flowing ? (
              <path d={cable.d} fill="none" strokeWidth="3" strokeLinecap="round" stroke={cable.color} className="story-power-grid__flow" style={{ filter: `drop-shadow(0 0 4px ${cable.color})` }} />
            ) : null}
          </g>
        ))}
      </svg>

      <div ref={coreRef} className="relative z-10">
        <ReactorCore projectName={projectName} work={work} loading={loading} />
      </div>

      <ul className="story-power-grid__epics relative z-10 grid w-full grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" aria-label="Epics">
        {epics.map((group) => (
          <li key={group.key} data-epic-slot={group.key} data-percent={group.epic.progressPercent ?? ""} className="min-w-0">
            <StoryBattery
              box={group.epic}
              onOpen={onOpen}
              loading={loading}
              matched={isMatched(group)}
              matchesInside={matchesInside(group)}
              tag={group.outsideProject ? "outside this project" : undefined}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Coil ring: copper windings separated by light windows, ten of each. */
const COIL_PAIRS = 10;
const COIL_SWEEP = 26;
const WINDOW_SWEEP = 360 / COIL_PAIRS - COIL_SWEEP;

/** Path of a ring segment between radii `inner` and `outer`, from `start` to `end` degrees (0 = top, clockwise), centred at 100,100. */
function ringSegment(inner: number, outer: number, start: number, end: number): string {
  const point = (radius: number, degrees: number) => {
    const radians = ((degrees - 90) * Math.PI) / 180;
    return `${(100 + radius * Math.cos(radians)).toFixed(2)} ${(100 + radius * Math.sin(radians)).toFixed(2)}`;
  };
  const large = end - start > 180 ? 1 : 0;
  return `M ${point(outer, start)} A ${outer} ${outer} 0 ${large} 1 ${point(outer, end)} L ${point(inner, end)} A ${inner} ${inner} 0 ${large} 0 ${point(inner, start)} Z`;
}

/** Inverted triangle (point down) centred at 100,100 with the given circumradius. */
function triangle(radius: number, centerY = 104): string {
  return [-90 + 180, 30 + 180, 150 + 180]
    .map((degrees) => {
      const radians = (degrees * Math.PI) / 180;
      return `${(100 + radius * Math.cos(radians)).toFixed(2)},${(centerY + radius * Math.sin(radians)).toFixed(2)}`;
    })
    .join(" ");
}

/**
 * The project's reactor core, in the style of a sci-fi arc reactor (our own drawing): a ring of copper coils
 * and light windows, a turning inner ring, and a glowing inverted-triangle core whose brightness and pulse
 * grow with the project's capacity (D41).
 */
function ReactorCore({ projectName, work, loading }: Readonly<{ projectName: string; work: StoryMapSummary["work"]; loading: boolean }>) {
  const level = (work.progressPercent ?? 0) / 100;
  const full = work.progressPercent === 100;
  const glow = full ? "#4ade80" : "#5eead4";
  const lit = 0.3 + 0.7 * level;
  const style = {
    "--reactor-glow": glow,
    "--reactor-level": level,
    // Brighter and faster toward full: 3.2 s at empty, 1.2 s at 100%.
    "--reactor-pulse": `${(3.2 - 2 * level).toFixed(2)}s`,
  } as CSSProperties;

  return (
    <div
      className="story-reactor flex flex-col items-center gap-2"
      style={style}
      role="img"
      aria-label={`${projectName} core: ${work.total ? `${percentLabel(work)} charged, ${work.done} of ${work.total} work items done${work.inQc ? `, ${work.inQc} in QC` : ""}` : "no eligible work"}`}
    >
      <div className={cn("story-reactor__housing relative grid size-44 place-items-center", !work.total && "opacity-60")}>
        <span aria-hidden className="story-reactor__glow absolute inset-5 rounded-full" />
        <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden>
          <defs>
            <pattern id="story-reactor-winding" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(0)">
              <rect width="3" height="3" fill="#7c2d12" />
              <rect width="3" height="1.4" fill="#c2410c" />
            </pattern>
            <radialGradient id="story-reactor-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor={glow} />
              <stop offset="100%" stopColor={glow} stopOpacity="0.4" />
            </radialGradient>
          </defs>

          <circle cx="100" cy="100" r="97" fill="#0b1118" stroke="#3f3f46" strokeWidth="3" />
          <g className="story-reactor__coils">
            {Array.from({ length: COIL_PAIRS }, (_, index) => {
              const start = (360 / COIL_PAIRS) * index;
              return (
                <g key={index}>
                  <path d={ringSegment(68, 92, start, start + COIL_SWEEP)} fill="url(#story-reactor-winding)" stroke="#431407" strokeWidth="0.8" />
                  <path d={ringSegment(70, 90, start + COIL_SWEEP + 0.6, start + COIL_SWEEP + WINDOW_SWEEP - 0.6)} fill={glow} opacity={lit} />
                </g>
              );
            })}
          </g>
          <circle cx="100" cy="100" r="66" fill="#0e1a22" stroke="#1f2937" strokeWidth="2" />
          <circle className="story-reactor__ring" cx="100" cy="100" r="61" fill="none" stroke={glow} strokeWidth="2" strokeDasharray="14 6" opacity={0.35 + 0.5 * level} />
          <circle cx="100" cy="100" r="55" fill="none" stroke={glow} strokeWidth="0.8" opacity={0.3 + 0.4 * level} />

          <g className="story-reactor__heart">
            {/* Triangle frame: outer minus inner triangle, split into three bars by dark gaps at the corners. */}
            <polygon points={`${triangle(50)} ${triangle(32)}`} fill={glow} fillRule="evenodd" opacity={0.45 + 0.55 * level} />
            <polygon points={triangle(50)} fill="none" stroke="#0e1a22" strokeWidth="1.5" />
            {[0, 120, 240].map((degrees) => (
              <line key={degrees} x1="100" y1="104" x2="100" y2="50" stroke="#0e1a22" strokeWidth="3" transform={`rotate(${degrees + 180} 100 104)`} strokeDasharray="0 32 22" />
            ))}
            <polygon points={triangle(24)} fill="url(#story-reactor-core)" />
          </g>
        </svg>
        <span aria-hidden className="story-reactor__level relative mt-1 font-number text-xs font-semibold text-zinc-900">
          {percentLabel(work)}
        </span>
      </div>
      <div className="story-reactor__label flex flex-col items-center text-center text-xs text-muted-foreground">
        <span className="max-w-64 truncate text-sm text-foreground" title={projectName}>
          {projectName}
        </span>
        <span className="flex items-center gap-1.5">
          {work.total ? (
            <span>
              <span className="font-number text-foreground">{work.done}/{work.total}</span> done
              {work.inQc ? (
                <>
                  {" "}
                  · <span className="font-number text-foreground">{work.inQc}</span> in QC
                </>
              ) : null}
            </span>
          ) : (
            <span>no eligible work</span>
          )}
          <IncompleteMark box={{ missingChildren: 0 }} loading={loading} />
        </span>
      </div>
    </div>
  );
}
