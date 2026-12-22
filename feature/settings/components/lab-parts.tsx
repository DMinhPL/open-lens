"use client";

import { useRef, type ReactNode } from "react";
import { gsap, MOTION_OK, useGSAP } from "@/core/motion/gsap";
import { cn } from "@/core/utils";

/** Health of an instrument or uplink: drives its light colour and its signal trace. */
export type LabSignal = "ok" | "warn" | "error" | "off" | "busy";

export const LAB_SIGNAL_STYLE: Record<
  LabSignal,
  { color: string; text: string; label: string }
> = {
  ok: {
    color: "#10b981",
    text: "text-emerald-600 dark:text-emerald-400",
    label: "Online",
  },
  busy: {
    color: "#38bdf8",
    text: "text-sky-600 dark:text-sky-400",
    label: "Working",
  },
  warn: {
    color: "#f59e0b",
    text: "text-amber-600 dark:text-amber-400",
    label: "Standby",
  },
  error: {
    color: "#ef4444",
    text: "text-red-600 dark:text-red-400",
    label: "Fault",
  },
  off: { color: "#71717a", text: "text-muted-foreground", label: "Offline" },
};

/** Status light; pulses while the signal is live. */
export function LabLed({
  signal,
  className,
}: Readonly<{ signal: LabSignal; className?: string }>) {
  const { color } = LAB_SIGNAL_STYLE[signal];
  const live = signal === "ok" || signal === "busy" || signal === "error";
  return (
    <span
      aria-hidden
      className={cn(
        "lab-led relative inline-grid size-2.5 place-items-center",
        className,
      )}
    >
      {live && (
        <span
          className="lab-led__halo absolute inset-0 rounded-full motion-safe:animate-ping"
          style={{ backgroundColor: color, opacity: 0.45 }}
        />
      )}
      <span
        className="lab-led__core relative size-2.5 rounded-full"
        style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
      />
    </span>
  );
}

/** One wavelength of the trace, drawn twice so it can scroll seamlessly. */
const WAVE =
  "M0 15 C 10 3, 20 3, 30 15 S 50 27, 60 15 S 80 3, 90 15 S 110 27, 120 15";
const FLAT = "M0 15 L 120 15";

/**
 * Oscilloscope trace: a wave scrolling sideways when the signal is live (faster while busy),
 * a jittery wave on a fault, and a flat line when offline or on standby.
 */
function SignalTrace({ signal }: Readonly<{ signal: LabSignal }>) {
  const scope = useRef<SVGSVGElement>(null);
  const live = signal === "ok" || signal === "busy" || signal === "error";
  const { color } = LAB_SIGNAL_STYLE[signal];

  useGSAP(
    () => {
      if (!live) return;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.fromTo(
          ".lab-trace__wave",
          { x: 0 },
          {
            x: -120,
            duration: signal === "busy" ? 0.8 : signal === "error" ? 0.35 : 2.2,
            ease: "none",
            repeat: -1,
          },
        );
        if (signal === "error")
          gsap.to(".lab-trace__wave", {
            scaleY: 1.6,
            transformOrigin: "50% 50%",
            duration: 0.12,
            yoyo: true,
            repeat: -1,
          });
      });
      return () => media.revert();
    },
    { scope, dependencies: [signal], revertOnUpdate: true },
  );

  return (
    <svg
      ref={scope}
      aria-hidden
      viewBox="0 0 120 30"
      preserveAspectRatio="none"
      className="lab-trace h-8 w-full overflow-hidden"
    >
      {/* Graticule: the faint grid of a scope screen. */}
      {[10, 20].map((y) => (
        <line
          key={y}
          x1="0"
          x2="120"
          y1={y}
          y2={y}
          className="lab-trace__grid stroke-foreground/10"
          strokeWidth="0.5"
        />
      ))}
      {[30, 60, 90].map((x) => (
        <line
          key={x}
          x1={x}
          x2={x}
          y1="0"
          y2="30"
          className="lab-trace__grid stroke-foreground/10"
          strokeWidth="0.5"
        />
      ))}
      <g className="lab-trace__wave">
        <path
          className="lab-trace__line"
          d={live ? WAVE : FLAT}
          fill="none"
          stroke={color}
          strokeWidth="1.6"
        />
        <path
          className="lab-trace__line"
          d={live ? WAVE : FLAT}
          fill="none"
          stroke={color}
          strokeWidth="1.6"
          transform="translate(120 0)"
        />
      </g>
    </svg>
  );
}

interface LabInstrumentProps {
  code: string;
  label: string;
  reading: string;
  detail?: string;
  signal: LabSignal;
  icon: ReactNode;
}

/** A gauge in the instrument rack: code, light, reading, and a live signal trace. */
export function LabInstrument({
  code,
  label,
  reading,
  detail,
  signal,
  icon,
}: Readonly<LabInstrumentProps>) {
  const style = LAB_SIGNAL_STYLE[signal];
  return (
    <div
      className={`lab-instrument lab-instrument--${signal} relative flex flex-col gap-2 overflow-hidden rounded-xl border bg-card/80 p-3 backdrop-blur`}
      style={{ borderColor: `${style.color}55` }}
    >
      <div className="lab-instrument__head flex items-center gap-2">
        <span className="lab-instrument__icon grid size-7 place-items-center rounded-md bg-foreground/5 text-muted-foreground">
          {icon}
        </span>
        <div className="lab-instrument__title flex min-w-0 flex-col">
          <span className="lab-instrument__code font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
            {code}
          </span>
          <span className="lab-instrument__label truncate text-xs font-semibold">
            {label}
          </span>
        </div>
        <span
          className={cn(
            "lab-instrument__status ml-auto flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider",
            style.text,
          )}
        >
          <LabLed signal={signal} />
          {style.label}
        </span>
      </div>
      <div className="lab-instrument__screen rounded-md border bg-zinc-950/90 px-2 py-1">
        <SignalTrace signal={signal} />
      </div>
      <div className="lab-instrument__readout flex min-w-0 flex-col">
        <span
          className="lab-instrument__reading truncate font-mono text-sm font-bold"
          title={reading}
        >
          {reading}
        </span>
        {detail && (
          <span
            className="lab-instrument__detail truncate text-[11px] text-muted-foreground"
            title={detail}
          >
            {detail}
          </span>
        )}
      </div>
    </div>
  );
}

interface LabStationProps {
  code: string;
  title: string;
  description: ReactNode;
  icon: ReactNode;
  signal?: LabSignal;
  className?: string;
  children: ReactNode;
}

/** A numbered lab station: corner-bracketed panel with a code plate, title, optional light, and its controls. */
export function LabStation({
  code,
  title,
  description,
  icon,
  signal,
  className,
  children,
}: Readonly<LabStationProps>) {
  return (
    <section
      className={cn(
        "lab-station relative flex flex-col gap-4 rounded-xl border bg-card/75 p-4 backdrop-blur",
        className,
      )}
    >
      {/* Corner brackets, like the frame of an instrument panel. */}
      {(
        [
          "left-0 top-0 border-l-2 border-t-2",
          "right-0 top-0 border-r-2 border-t-2",
          "bottom-0 left-0 border-b-2 border-l-2",
          "bottom-0 right-0 border-b-2 border-r-2",
        ] as const
      ).map((position) => (
        <span
          key={position}
          aria-hidden
          className={cn(
            "lab-station__bracket absolute size-3 rounded-[3px] border-primary/40",
            position,
          )}
        />
      ))}
      <header className="lab-station__header flex items-start gap-3">
        <span className="lab-station__icon grid size-9 shrink-0 place-items-center rounded-lg border bg-background/70 text-muted-foreground">
          {icon}
        </span>
        <div className="lab-station__title flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="lab-station__code font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {code}
          </span>
          <h2 className="lab-station__name text-sm font-semibold">{title}</h2>
          <div className="lab-station__description text-xs text-muted-foreground">
            {description}
          </div>
        </div>
        {signal && (
          <span
            className={cn(
              "lab-station__status flex shrink-0 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider",
              LAB_SIGNAL_STYLE[signal].text,
            )}
          >
            <LabLed signal={signal} />
            {LAB_SIGNAL_STYLE[signal].label}
          </span>
        )}
      </header>
      <div className="lab-station__body flex flex-col gap-3">{children}</div>
    </section>
  );
}

/**
 * Link diagram for an uplink: OpenLens ⇄ service. Packets flow both ways while it is connected;
 * the line breaks with a red mark when it is not.
 */
export function LabUplink({
  service,
  signal,
}: Readonly<{ service: string; signal: LabSignal }>) {
  const scope = useRef<HTMLDivElement>(null);
  const connected = signal === "ok" || signal === "busy";
  const { color } = LAB_SIGNAL_STYLE[signal];

  useGSAP(
    () => {
      if (!connected) return;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.utils
          .toArray<HTMLElement>(".lab-uplink__packet--out")
          .forEach((packet, index) => {
            gsap.fromTo(
              packet,
              { left: "0%", opacity: 0 },
              {
                left: "100%",
                opacity: 1,
                duration: 1.6,
                ease: "none",
                repeat: -1,
                delay: index * 0.8,
                keyframes: { opacity: [0, 1, 1, 0] },
              },
            );
          });
        gsap.utils
          .toArray<HTMLElement>(".lab-uplink__packet--in")
          .forEach((packet, index) => {
            gsap.fromTo(
              packet,
              { left: "100%" },
              {
                left: "0%",
                duration: 1.6,
                ease: "none",
                repeat: -1,
                delay: 0.4 + index * 0.8,
                keyframes: { opacity: [0, 1, 1, 0] },
              },
            );
          });
      });
      return () => media.revert();
    },
    { scope, dependencies: [connected], revertOnUpdate: true },
  );

  return (
    <div
      ref={scope}
      aria-hidden
      className="lab-uplink flex items-center gap-2 rounded-lg border border-dashed bg-background/50 px-3 py-2"
    >
      <span className="lab-uplink__node lab-uplink__node--local shrink-0 rounded-md border bg-card px-2 py-1 font-mono text-[10px] font-semibold">
        OpenLens
      </span>
      <span className="lab-uplink__line relative h-4 flex-1">
        <span
          className={cn(
            "lab-uplink__wire absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2",
            connected ? "lab-uplink__wire--connected border-solid" : "lab-uplink__wire--broken border-dashed",
          )}
          style={{ borderColor: connected ? `${color}99` : `${color}66` }}
        />
        {connected ? (
          <>
            {[0, 1].map((index) => (
              <span
                key={`out-${index}`}
                className="lab-uplink__packet lab-uplink__packet--out absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0"
                style={{
                  backgroundColor: color,
                  boxShadow: `0 0 6px ${color}`,
                }}
              />
            ))}
            {[0, 1].map((index) => (
              <span
                key={`in-${index}`}
                className="lab-uplink__packet lab-uplink__packet--in absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/70 opacity-0"
              />
            ))}
          </>
        ) : (
          <span className="lab-uplink__break absolute left-1/2 top-1/2 grid size-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-red-500 text-[10px] font-black leading-none text-white">
            ×
          </span>
        )}
      </span>
      <span className="lab-uplink__node lab-uplink__node--remote shrink-0 rounded-md border bg-card px-2 py-1 font-mono text-[10px] font-semibold">
        {service}
      </span>
    </div>
  );
}
