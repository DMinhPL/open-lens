"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { RotateCw } from "lucide-react";
import { gsap, MOTION_OK, MOTION_REDUCED, useGSAP } from "@/core/motion/gsap";
import { Button } from "@/components/ui/button";

export interface StreamStatusProps {
  pageClassName: string;
  rangeLabel?: string;
  report: unknown;
  receivedCount: number;
  totalCount: number;
  isComplete: boolean;
  isLoading: boolean;
  error: string | null;
  loadingLabel?: string;
  updatingLabel?: string;
  initialErrorLabel?: string;
  refreshErrorLabel?: string;
  errorClassName?: string;
  /** When the shown report finished streaming (`Date.now()`); shows "Updated …" when set. */
  lastUpdated?: number | null;
  /** Restreams the report; shows a Refresh button when set. */
  refresh?: () => void;
}

const LARGE_TEETH = 10;
const SMALL_TEETH = 7;
/** Seconds for one turn of the large gear; the small gear turns faster by the tooth ratio. */
const LARGE_TURN_SECONDS = 4;
/** Cells in the segmented progress bar. */
const SEGMENTS = 24;
const DIGITS = Array.from({ length: 10 }, (_, digit) => digit);

/** SVG path for a gear with trapezoid teeth, centred on (cx, cy). */
function gearPath(teeth: number, outer: number, root: number, cx: number, cy: number): string {
  const step = (Math.PI * 2) / teeth;
  const point = (radius: number, angle: number) => `${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`;
  const parts: string[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const angle = tooth * step;
    parts.push(`${tooth === 0 ? "M" : "L"} ${point(root, angle)}`, `L ${point(outer, angle + step * 0.18)}`, `L ${point(outer, angle + step * 0.42)}`, `L ${point(root, angle + step * 0.6)}`);
  }
  return `${parts.join(" ")} Z`;
}

const LARGE_GEAR = gearPath(LARGE_TEETH, 14, 10.5, 17, 17);
const SMALL_GEAR = gearPath(SMALL_TEETH, 9.5, 6.8, 31.5, 31.5);

/** Lit cell colour: a deep navy → bright blue ramp along the bar, with a matching glow. */
function segmentStyle(index: number): CSSProperties {
  const step = index / (SEGMENTS - 1);
  const color = `oklch(${(0.36 + step * 0.3).toFixed(3)} ${(0.14 + step * 0.06).toFixed(3)} ${(266 - step * 8).toFixed(0)})`;
  return { backgroundColor: color, boxShadow: `0 0 5px ${color}` };
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia(MOTION_REDUCED).matches;
}

/** How often the "Updated … ago" text is recomputed. */
const CLOCK_TICK_MS = 15_000;

function subscribeToClock(onTick: () => void) {
  const id = window.setInterval(onTick, CLOCK_TICK_MS);
  return () => window.clearInterval(id);
}

/** Current time rounded down to the clock tick, so the value is stable between ticks; 0 on the server. */
function useClock(): number {
  return useSyncExternalStore(
    subscribeToClock,
    () => Math.floor(Date.now() / CLOCK_TICK_MS) * CLOCK_TICK_MS,
    () => 0,
  );
}

/** "just now", "5 min ago", "2 h ago" or "3 days ago". */
function formatAge(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/**
 * The report's freshness line: "Updated 14:32 · 5 min ago" and a Refresh button. Stays on the page
 * (unlike the progress panel, which slides away when a stream finishes). While a stream runs it
 * reads "Updating…" and the button spins and is disabled.
 */
function StreamFreshness({ baseClass, lastUpdated, refresh, active }: Readonly<{ baseClass: string; lastUpdated: number | null; refresh?: () => void; active: boolean }>) {
  const now = useClock();
  const updatedAt = lastUpdated === null ? null : new Date(lastUpdated);
  const sameDay = updatedAt !== null && now > 0 && updatedAt.toDateString() === new Date(now).toDateString();
  const timeLabel = updatedAt?.toLocaleString(undefined, sameDay ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const ageLabel = updatedAt !== null && now > 0 ? formatAge(Math.max(0, now - updatedAt.getTime())) : null;

  return (
    <div className={`${baseClass}freshness stream-status__freshness flex items-center justify-end gap-2 text-xs text-muted-foreground`}>
      <span className="stream-status__freshness-text">
        {active ? "Updating…" : null}
        {!active && updatedAt ? (
          <>
            Updated <time className="stream-status__freshness-time font-medium text-foreground/80" dateTime={updatedAt.toISOString()} title={updatedAt.toLocaleString()}>{timeLabel}</time>
            {ageLabel ? <span className="stream-status__freshness-age"> · {ageLabel}</span> : null}
          </>
        ) : null}
      </span>
      {refresh ? (
        <Button type="button" variant="outline" size="xs" className="stream-status__refresh" onClick={refresh} disabled={active} aria-label={active ? "Refreshing report" : "Refresh report"}>
          <RotateCw className={`stream-status__refresh-icon ${active ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </Button>
      ) : null}
    </div>
  );
}

/** Mechanical counter: each digit is a drum that rolls to its value. */
function Odometer({ value, width, className }: Readonly<{ value: number; width: number; className: string }>) {
  const scope = useRef<HTMLSpanElement>(null);
  const digits = String(Math.max(0, value)).padStart(width, "0").split("");
  useGSAP(
    () => {
      const duration = prefersReducedMotion() ? 0 : 0.55;
      gsap.utils.toArray<HTMLElement>(".odometer__drum", scope.current).forEach((drum) => {
        gsap.to(drum, { yPercent: -10 * Number(drum.dataset.digit), duration, ease: "back.out(1.4)", overwrite: true });
      });
    },
    { scope, dependencies: [digits.join("")] },
  );
  return (
    <span ref={scope} className={`odometer ${className} inline-flex gap-px`} aria-hidden="true">
      {digits.map((digit, index) => (
        <span key={`${digits.length}-${index}`} className="odometer__cell relative h-5 w-3.5 overflow-hidden rounded-[2px] border border-black/10 bg-gradient-to-b from-white via-zinc-100 to-white text-center font-number text-xs leading-5 font-semibold text-blue-900 shadow-[inset_0_2px_3px_rgb(0_0_0/0.12)] dark:border-white/10 dark:from-zinc-800 dark:via-zinc-900 dark:to-zinc-800 dark:text-blue-300 dark:shadow-[inset_0_2px_3px_rgb(0_0_0/0.6)]">
          <span className="odometer__drum absolute inset-x-0 top-0 flex flex-col" data-digit={digit}>
            {DIGITS.map((face) => <span key={face} className="odometer__face h-5">{face}</span>)}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Shared loading, progress, partial-data, and stream-error presentation for PM reports. */
export function StreamStatus({ pageClassName, rangeLabel, report, receivedCount, totalCount, isComplete, isLoading, error, loadingLabel = "Loading report", updatingLabel = "Updating report", initialErrorLabel = "Failed to load data", refreshErrorLabel = "Refresh failed; showing partial/cached report", errorClassName, lastUpdated = null, refresh }: StreamStatusProps) {
  const loading = !report && isLoading;
  const streaming = Boolean(report) && !isComplete && !error;
  const statusActive = loading || streaming;
  const [isStatusVisible, setIsStatusVisible] = useState(statusActive);
  const toastRef = useRef<HTMLDivElement>(null);
  const gearsRef = useRef<gsap.core.Timeline | null>(null);
  const litRef = useRef(0);

  useEffect(() => {
    if (statusActive) {
      // Streaming resumed mid-exit: put the panel and gears back.
      if (toastRef.current) gsap.set(toastRef.current, { x: 0, opacity: 1 });
      if (gearsRef.current) gearsRef.current.timeScale(1);
      const timeoutId = window.setTimeout(() => setIsStatusVisible(true), 0);
      return () => window.clearTimeout(timeoutId);
    }
    if (!isStatusVisible) return;
    const toast = toastRef.current;
    if (!toast || prefersReducedMotion()) {
      const timeoutId = window.setTimeout(() => setIsStatusVisible(false), 400);
      return () => window.clearTimeout(timeoutId);
    }
    // Wind the gears down, hold on DONE for a beat, then slide the panel away.
    const exit = gsap.timeline({ onComplete: () => setIsStatusVisible(false) });
    if (gearsRef.current) exit.to(gearsRef.current, { timeScale: 0, duration: 0.7, ease: "power2.out" }, 0);
    exit.to(toast, { x: 56, opacity: 0, duration: 0.25, ease: "power2.in" }, 0.9);
    return () => {
      exit.kill();
    };
  }, [isStatusVisible, statusActive]);

  const shown = loading || streaming || isStatusVisible;
  const percent = totalCount > 0 ? Math.min(100, Math.round((receivedCount / totalCount) * 100)) : null;
  const lit = statusActive ? (percent === null ? 0 : Math.round((percent / 100) * SEGMENTS)) : SEGMENTS;

  // Entrance and the endless gear train.
  useGSAP(
    () => {
      if (!shown) return;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.fromTo(toastRef.current, { x: 56, opacity: 0 }, { x: 0, opacity: 1, duration: 0.4, ease: "back.out(1.6)" });
        const gears = gsap.timeline({ repeat: -1 });
        gears.to(".stream-status__gear--large", { rotation: 360, transformOrigin: "50% 50%", duration: LARGE_TURN_SECONDS, ease: "none" }, 0);
        gears.to(".stream-status__gear--small", { rotation: -360 * (LARGE_TEETH / SMALL_TEETH), transformOrigin: "50% 50%", duration: LARGE_TURN_SECONDS, ease: "none" }, 0);
        gearsRef.current = gears;
        return () => {
          gearsRef.current = null;
        };
      });
      return () => media.revert();
    },
    { scope: toastRef, dependencies: [shown] },
  );

  // Running indicators: the blinking lamp, and a scanner while the total is still unknown. Reverted when the state changes.
  const scanning = statusActive && percent === null;
  useGSAP(
    () => {
      if (!shown || !statusActive) return;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.to(".stream-status__lamp", { opacity: 0.25, duration: 0.45, ease: "steps(1)", repeat: -1, yoyo: true });
        if (scanning) gsap.fromTo(".stream-status__scanner", { xPercent: 0 }, { xPercent: 500, duration: 1.1, ease: "sine.inOut", repeat: -1, yoyo: true });
      });
      return () => media.revert();
    },
    { scope: toastRef, dependencies: [shown, statusActive, scanning], revertOnUpdate: true },
  );

  // Each batch of work packages kicks the gears and clicks new cells on, like a ratchet.
  useGSAP(
    () => {
      if (!shown) return;
      const previous = litRef.current;
      litRef.current = lit;
      if (prefersReducedMotion()) return;
      if (gearsRef.current && statusActive && receivedCount > 0) {
        gsap.timeline().to(gearsRef.current, { timeScale: 2.6, duration: 0.15, ease: "power1.out" }).to(gearsRef.current, { timeScale: 1, duration: 0.9, ease: "power2.out" });
      }
      if (lit > previous) {
        const cells = gsap.utils.toArray<HTMLElement>(".stream-status__segment", toastRef.current).slice(previous, lit);
        gsap.fromTo(cells, { scaleY: 0.35, opacity: 0.4 }, { scaleY: 1, opacity: 1, duration: 0.25, stagger: 0.03, ease: "back.out(3)", overwrite: true });
      }
    },
    { scope: toastRef, dependencies: [receivedCount, lit, shown] },
  );

  const errorBaseClass = errorClassName ?? pageClassName.replace(/__status$/, "__");
  const title = loading ? loadingLabel : updatingLabel;
  const counterWidth = Math.max(3, String(totalCount).length);
  const lamp = statusActive ? { label: "Running", tone: "stream-status__lamp--running bg-amber-400 shadow-[0_0_6px_rgb(251_191_36/0.9)]", text: "text-amber-400" } : { label: "Done", tone: "stream-status__lamp--done bg-emerald-400 shadow-[0_0_6px_rgb(52_211_153/0.9)]", text: "text-emerald-400" };
  const progressText = percent !== null ? `${receivedCount.toLocaleString()} of ${totalCount.toLocaleString()} work packages, ${percent}%` : receivedCount > 0 ? `${receivedCount.toLocaleString()} work packages` : "Starting up";

  return <>
    {shown ? (
      <div ref={toastRef} role="status" aria-live="polite" aria-atomic="true" className={`${pageClassName} stream-status fixed right-0 top-20 z-50 w-[22rem] max-w-[calc(100vw-1rem)] rounded-bl-xl rounded-tl-xl border border-r-0 border-blue-900/40 bg-background/95 bg-gradient-to-br from-blue-900/[0.08] via-transparent to-blue-600/[0.06] dark:border-blue-500/40 dark:from-blue-900/30 dark:to-blue-950/20 p-3 pr-4 text-foreground shadow-xl backdrop-blur`}>
        {(["left-1 top-1 border-l-2 border-t-2", "left-1 bottom-1 border-b-2 border-l-2"] as const).map((position) => (
          <span key={position} aria-hidden="true" className={`stream-status__bracket absolute size-2.5 rounded-[2px] border-blue-800/80 dark:border-blue-400/70 ${position}`} />
        ))}
        <span className="sr-only">{title}{rangeLabel ? ` for ${rangeLabel}` : ""}: {progressText}</span>

        <div className="stream-status__head flex items-center gap-2 pl-2 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground" aria-hidden="true">
          <span className="stream-status__code">OP·SYNC</span>
          {rangeLabel ? <span className="stream-status__range truncate normal-case tracking-normal">{rangeLabel}</span> : null}
          <span className={`stream-status__state ml-auto flex shrink-0 items-center gap-1.5 font-semibold ${lamp.text}`}>
            <span className={`stream-status__lamp size-1.5 rounded-full ${lamp.tone}`} />
            {lamp.label}
          </span>
        </div>

        <div className="stream-status__body mt-2 flex items-center gap-3" aria-hidden="true">
          <div className={`${pageClassName}-icon stream-status__housing relative grid size-14 shrink-0 place-items-center rounded-lg border border-blue-900/30 bg-gradient-to-br from-blue-50 to-blue-100 shadow-[inset_0_2px_6px_rgb(0_0_0/0.12)] dark:border-blue-400/20 dark:from-blue-950 dark:to-slate-950 dark:shadow-[inset_0_2px_6px_rgb(0_0_0/0.7)]`}>
            {(["left-1 top-1", "right-1 top-1", "left-1 bottom-1", "right-1 bottom-1"] as const).map((position) => (
              <span key={position} className={`stream-status__bolt absolute size-1 rounded-full bg-amber-500 shadow-[0_0_2px_rgb(245_158_11/0.8)] ${position}`} />
            ))}
            <svg className="stream-status__gears size-11" viewBox="0 0 48 48">
              <g className="stream-status__gear stream-status__gear--large text-blue-900 dark:text-blue-400">
                <path d={LARGE_GEAR} fill="currentColor" />
                <circle cx="17" cy="17" r="4" className="fill-blue-50 dark:fill-blue-950" />
                <circle cx="17" cy="17" r="1.6" fill="currentColor" />
              </g>
              <g className="stream-status__gear stream-status__gear--small text-amber-500 dark:text-amber-400">
                <path d={SMALL_GEAR} fill="currentColor" />
                <circle cx="31.5" cy="31.5" r="2.6" className="fill-blue-50 dark:fill-blue-950" />
              </g>
            </svg>
          </div>

          <div className={`${pageClassName}-content stream-status__content flex min-w-0 flex-1 flex-col gap-1.5`}>
            <span className={`${pageClassName}-title stream-status__title truncate bg-gradient-to-r from-blue-950 to-blue-700 bg-clip-text font-mono text-transparent dark:from-blue-200 dark:to-blue-400 text-[11px] font-semibold uppercase tracking-[0.16em]`}>{title}</span>
            <div className={`${pageClassName}-progress stream-status__readout flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground`}>
              <Odometer className="stream-status__counter" value={receivedCount} width={counterWidth} />
              <span className="stream-status__total">/ {totalCount > 0 ? totalCount.toLocaleString() : "···"}</span>
              <span className="stream-status__unit">WP</span>
              <span className="stream-status__percent ml-auto tabular-nums font-number text-xs font-semibold text-blue-900 dark:text-blue-300">{percent !== null ? `${String(percent).padStart(3, "\u2007")}%` : "--%"}</span>
            </div>
          </div>
        </div>

        <div className="stream-status__gauge mt-2.5 pl-2" aria-hidden="true">
          <div className="stream-status__track progress-shimmer relative flex gap-[3px] overflow-hidden rounded-[3px] border border-black/10 bg-zinc-100 p-[3px] dark:border-white/10 dark:bg-zinc-950">
            {Array.from({ length: SEGMENTS }, (_, index) => (
              <span key={index} className={`stream-status__segment h-2.5 flex-1 origin-bottom rounded-[1px] ${index < lit ? "stream-status__segment--lit" : "bg-zinc-300/70 dark:bg-zinc-800"}`} style={index < lit ? segmentStyle(index) : undefined} />
            ))}
            {scanning ? <span className="stream-status__scanner absolute inset-y-[3px] left-[3px] w-1/6 rounded-[1px] bg-blue-500/80 shadow-[0_0_8px_rgb(59_130_246/0.9)]" /> : null}
          </div>
          <div className="stream-status__scale mt-1 flex justify-between font-number text-[8px] text-muted-foreground/70">
            {[0, 25, 50, 75, 100].map((tick) => <span key={tick} className="stream-status__tick">{tick}</span>)}
          </div>
        </div>
      </div>
    ) : null}
    {refresh || lastUpdated !== null ? <StreamFreshness baseClass={errorBaseClass} lastUpdated={lastUpdated} refresh={refresh} active={statusActive} /> : null}
    {error && !report ? <p className={`${errorBaseClass}error ${errorBaseClass}error--initial text-sm text-destructive`}>{initialErrorLabel}: {error}</p> : null}
    {error && report ? <p className={`${errorBaseClass}error ${errorBaseClass}error--refresh text-sm text-destructive`}>{refreshErrorLabel}: {error}</p> : null}
  </>;
}
