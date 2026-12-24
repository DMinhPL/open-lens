"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2Icon } from "lucide-react";
import { getTypeColor } from "@/core/colors/type-colors";
import { cn } from "@/core/utils";
import type { AgentRosterTotals, WorkloadAgent } from "@/feature/workload/agent-roster";
import { AGENT_STATE_STYLE, AgentNode } from "@/feature/workload/components/agent-node";
import { BatIcon } from "@/feature/workload/components/bat-icon";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { gsap, MOTION_OK, useGSAP } from "@/core/motion/gsap";

/** Above this many agents the radial map gets cramped, so only the grid layout is used. */
const MAX_RADIAL_AGENTS = 16;
const VIEW_WIDTH = 1000;

interface AgentNetworkProps {
  agents: WorkloadAgent[];
  totals: AgentRosterTotals;
  hubTitle: string;
  hubSubtitle: string;
  onSelectAgent: (agent: WorkloadAgent) => void;
  className?: string;
}

interface PlacedAgent {
  agent: WorkloadAgent;
  x: number;
  y: number;
  wire: string;
}

/**
 * Places agents on one ellipse around the hub, or two for larger teams. The busiest agents
 * (first in the list) take the inner ring, closest to the core.
 */
function layoutRadial(agents: WorkloadAgent[]): { placed: PlacedAgent[]; height: number } {
  const twoRings = agents.length > 8;
  const height = twoRings ? 800 : 640;
  const cx = VIEW_WIDTH / 2;
  const cy = height / 2;
  const innerCount = twoRings ? Math.min(6, Math.floor(agents.length * 0.4)) : agents.length;
  const rings = [
    { members: agents.slice(0, innerCount), rx: twoRings ? 250 : 370, ry: twoRings ? 185 : 228, offset: 0 },
    { members: agents.slice(innerCount), rx: 420, ry: 315, offset: 0.5 },
  ];

  const placed = rings.flatMap((ring) =>
    ring.members.map((agent, index) => {
      const angle = -Math.PI / 2 + ((index + ring.offset) / ring.members.length) * Math.PI * 2;
      const x = cx + ring.rx * Math.cos(angle);
      const y = cy + ring.ry * Math.sin(angle);
      // Bend each wire slightly, perpendicular to its direction, so the map reads as a network.
      const bend = 0.12;
      const qx = (cx + x) / 2 - (y - cy) * bend;
      const qy = (cy + y) / 2 + (x - cx) * bend;
      return { agent, x, y, wire: `M ${cx} ${cy} Q ${qx} ${qy} ${x} ${y}` };
    }),
  );
  return { placed, height };
}

/** Number of task particles on a wire: more tickets left, more traffic. */
function particleCount(agent: WorkloadAgent) {
  return agent.left === 0 ? 0 : Math.min(4, Math.ceil(agent.left / 3));
}

function NetworkStats({ totals }: Readonly<{ totals: AgentRosterTotals }>) {
  const stats = [
    { key: "left", label: "Tickets left", value: totals.left },
    { key: "tasks", label: "Tasks", value: totals.taskCount, dot: getTypeColor("Task") },
    { key: "bugs", label: "Bugs", value: totals.bugCount, dot: getTypeColor("Bug") },
    { key: "feedback", label: "Feedback", value: totals.feedbackCount, dot: getTypeColor("Feedback") },
    { key: "in-progress", label: "In progress", value: totals.activeCount, dot: AGENT_STATE_STYLE.working.color },
    { key: "overdue", label: "Overdue", value: totals.overdueCount, dot: AGENT_STATE_STYLE.overdue.color },
  ];

  return (
    <dl className="agent-network__stats grid grid-cols-2 gap-2 sm:grid-cols-6">
      {stats.map((stat) => (
        <div
          key={stat.key}
          className={`agent-network__stat agent-network__stat--${stat.key} rounded-xl border bg-card/70 px-3 py-2 backdrop-blur`}
        >
          <dt className="agent-network__stat-label flex items-center gap-1.5 text-[11px] text-muted-foreground">
            {stat.dot && <span aria-hidden className="agent-network__stat-dot size-2 rounded-full" style={{ backgroundColor: stat.dot }} />}
            {stat.label}
          </dt>
          <dd className="agent-network__stat-value text-2xl font-bold">
            <AnimatedNumber value={stat.value} className="agent-network__stat-number" />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function NetworkHub({
  title,
  subtitle,
  left,
  agentCount,
}: Readonly<{ title: string; subtitle: string; left: number; agentCount: number }>) {
  return (
    <div className="agent-network__hub relative grid size-[150px] place-items-center">
      <span aria-hidden className="agent-network__ripple agent-network__ripple--inner absolute inset-0 rounded-full border border-amber-400/50" />
      <span
        aria-hidden
        className="agent-network__ripple agent-network__ripple--outer absolute inset-0 rounded-full border border-yellow-600/35"
        style={{ animationDelay: "1.5s" }}
      />
      <span
        aria-hidden
        className="agent-network__orbit absolute -inset-2 rounded-full border border-dashed border-amber-400/35 motion-safe:animate-[spin_18s_linear_infinite]"
      >
        <span className="agent-network__orbit-satellite absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-amber-400 shadow-[0_0_8px_2px] shadow-amber-400/60" />
      </span>
      <div className="agent-network__core relative grid size-[124px] place-items-center rounded-full bg-gradient-to-br from-amber-200 via-amber-500 to-yellow-700 p-[2px] shadow-[0_0_40px_-4px] shadow-amber-500/50">
        <div className="agent-network__core-body flex size-full flex-col items-center justify-center gap-0.5 rounded-full bg-zinc-950 px-3 text-center text-zinc-100 [background-image:radial-gradient(circle_at_50%_30%,rgb(63_63_70/0.6),transparent_70%)]">
          <BatIcon className="agent-network__core-icon size-7 text-amber-400 drop-shadow-[0_0_6px_rgb(251_191_36/0.6)]" />
          <span className="agent-network__core-title max-w-full truncate text-[11px] font-semibold" title={title}>
            {title}
          </span>
          <AnimatedNumber value={left} className="agent-network__core-count text-lg font-bold leading-none text-white" />
          <span className="agent-network__core-subtitle text-[10px] text-zinc-400">
            {subtitle} · {agentCount}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Animated "AI agent workflow" view of open Task/Bug/Feedback workload: a core hub delegating tickets to each agent.
 * GSAP draws the wires, launches agents out of the hub, and flies ticket packets along each wire;
 * an agent's orb pulses as each packet lands.
 */
export function AgentNetwork({ agents, totals, hubTitle, hubSubtitle, onSelectAgent, className }: Readonly<AgentNetworkProps>) {
  const scope = useRef<HTMLDivElement>(null);
  const packetFlights = useRef(new Map<string, gsap.core.Timeline[]>());
  const [hovered, setHovered] = useState<string | null>(null);
  const radial = useMemo(() => layoutRadial(agents), [agents]);
  const canUseRadial = agents.length > 0 && agents.length <= MAX_RADIAL_AGENTS;

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.from(".agent-network__stat", { y: 14, opacity: 0, duration: 0.5, stagger: 0.06, ease: "power2.out", clearProps: "transform,opacity" });
        gsap.from(".agent-network__core", { scale: 0.4, rotation: -30, duration: 0.9, ease: "back.out(1.8)", clearProps: "transform" });

        const map = scope.current?.querySelector<HTMLElement>(".agent-network__map");
        const mapVisible = map !== null && map !== undefined && getComputedStyle(map).display !== "none";

        if (map && mapVisible) {
          const width = map.clientWidth;
          const height = map.clientHeight;

          // Wires draw outward from the hub.
          gsap.utils.toArray<SVGPathElement>(".agent-network__wire-halo", map).forEach((path, index) => {
            const length = path.getTotalLength();
            gsap.fromTo(
              path,
              { strokeDasharray: length, strokeDashoffset: length },
              { strokeDashoffset: 0, duration: 0.9, delay: 0.2 + index * 0.05, ease: "power2.out", clearProps: "strokeDasharray,strokeDashoffset" },
            );
          });

          radial.placed.forEach(({ agent, x, y }, index) => {
            const node = map.querySelector<HTMLElement>(`[data-agent-index="${index}"]`);
            const orb = node?.querySelector<HTMLElement>(".agent-node__orb");
            const path = map.querySelector<SVGPathElement>(`[data-wire-index="${index}"]`);
            if (!node || !orb || !path) return;

            // Each agent launches out of the hub to its seat on the ring.
            gsap.from(node, {
              x: ((VIEW_WIDTH / 2 - x) / VIEW_WIDTH) * width,
              y: ((radial.height / 2 - y) / radial.height) * height,
              scale: 0.3,
              duration: 1,
              delay: 0.2 + index * 0.06,
              ease: "back.out(1.4)",
              clearProps: "transform",
            });

            // Ticket packets fly hub → agent; the orb pulses as each one lands.
            const duration = agent.state === "queued" ? 4 : 2.4;
            const packets = gsap.utils.toArray<SVGElement>(`[data-packet-of="${index}"]`, map);
            const flights = packets.map((packet, order) => {
              const flight = gsap.timeline({ repeat: -1, delay: 1.2 + (order * duration) / packets.length + index * 0.1 });
              flight
                .to(packet, { motionPath: { path, align: path, alignOrigin: [0.5, 0.5], autoRotate: true }, duration, ease: "power1.inOut" }, 0)
                .fromTo(packet, { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0)
                .to(packet, { opacity: 0, scale: 0.4, duration: 0.25 }, duration - 0.25)
                .call(() => {
                  gsap.fromTo(orb, { scale: 1.18 }, { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.4)" });
                }, undefined, duration)
                .set(packet, { scale: 1 });
              return flight;
            });
            packetFlights.current.set(agent.name, flights);
          });
        } else {
          gsap.from(".agent-network__node--grid", { y: 24, opacity: 0, duration: 0.5, stagger: 0.04, ease: "back.out(1.5)", clearProps: "transform,opacity" });
          gsap.from(".agent-network__conveyor", { scaleX: 0, duration: 0.8, ease: "power2.out", clearProps: "transform" });
        }
      });
      return () => {
        packetFlights.current.clear();
        media.revert();
      };
    },
    { scope, dependencies: [radial], revertOnUpdate: true },
  );

  // Hovering an agent speeds up the packets on its wire.
  useEffect(() => {
    packetFlights.current.forEach((flights, name) => {
      flights.forEach((flight) => gsap.to(flight, { timeScale: name === hovered ? 2.5 : 1, duration: 0.4 }));
    });
  }, [hovered]);

  const hub = <NetworkHub title={hubTitle} subtitle={hubSubtitle} left={totals.left} agentCount={agents.length} />;

  return (
    <div ref={scope} className={cn("agent-network flex flex-col gap-4", className)}>
      <NetworkStats totals={totals} />

      <div className="agent-network__legend flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {Object.values(AGENT_STATE_STYLE).map((state) => (
          <span
            key={state.label}
            className={`agent-network__legend-item agent-network__legend-item--${state.label.toLowerCase()} flex items-center gap-1.5`}
          >
            <span aria-hidden className="agent-network__legend-swatch size-2.5 rounded-full" style={{ backgroundColor: state.color }} />
            {state.label}
          </span>
        ))}
        <span className="agent-network__legend-item agent-network__legend-item--ring flex items-center gap-1.5">
          <span
            aria-hidden
            className="agent-network__legend-swatch agent-network__legend-swatch--ring size-2.5 rounded-full"
            style={{ background: `conic-gradient(${getTypeColor("Task")} 0 40%, ${getTypeColor("Bug")} 40% 75%, ${getTypeColor("Feedback")} 75% 100%)` }}
          />
          Ring: task / bug / feedback share
        </span>
        <span className="agent-network__legend-item agent-network__legend-item--particles">
          Flying packets: tickets delegated to that person
        </span>
      </div>

      {agents.length === 0 ? (
        <div className="agent-network__empty flex flex-col items-center gap-3 py-10 text-center">
          {hub}
          <p className="agent-network__empty-message flex items-center gap-1.5 text-sm text-muted-foreground">
            <CheckCircle2Icon className="agent-network__empty-icon size-4 text-emerald-500" aria-hidden />
            All clear: no unfinished Task, Bug or Feedback work.
          </p>
        </div>
      ) : (
        <>
          {/* Radial map: large screens with a team small enough to read. */}
          {canUseRadial && (
            <div
              className={cn("agent-network__map relative hidden w-full", agents.length > 8 ? "xl:block" : "lg:block")}
              style={{ aspectRatio: `${VIEW_WIDTH} / ${radial.height}` }}
            >
              <div
                aria-hidden
                className="agent-network__grid-bg absolute inset-0 rounded-2xl [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_80%)]"
              />
              <svg
                aria-hidden
                className="agent-network__wires absolute inset-0 size-full overflow-visible"
                viewBox={`0 0 ${VIEW_WIDTH} ${radial.height}`}
              >
                {radial.placed.map(({ agent, wire }, index) => {
                  const state = AGENT_STATE_STYLE[agent.state];
                  const lit = hovered === agent.name;
                  const dim = hovered !== null && !lit;
                  return (
                    <g
                      key={agent.name}
                      className={`agent-network__wire-group agent-network__wire-group--${agent.state} transition-opacity duration-300`}
                      style={{ opacity: dim ? 0.15 : 1 }}
                    >
                      <path
                        d={wire}
                        fill="none"
                        stroke={state.color}
                        strokeOpacity={lit ? 0.35 : 0.12}
                        strokeWidth={lit ? 10 : 6}
                        className="agent-network__wire-halo"
                      />
                      <path
                        d={wire}
                        fill="none"
                        stroke={state.color}
                        strokeOpacity={lit ? 1 : 0.7}
                        strokeWidth={lit ? 2.5 : 1.5}
                        data-wire-index={index}
                        className={cn("agent-network__wire", agent.state === "queued" && "agent-network__wire--slow")}
                      />
                      {Array.from({ length: particleCount(agent) }, (_, packet) => (
                        <rect
                          key={packet}
                          data-packet-of={index}
                          width={11}
                          height={8}
                          rx={1.5}
                          fill={state.color}
                          stroke="white"
                          strokeOpacity={0.6}
                          strokeWidth={0.8}
                          opacity={0}
                          className="agent-network__packet"
                        />
                      ))}
                    </g>
                  );
                })}
              </svg>

              <div className="agent-network__hub-slot absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">{hub}</div>

              {radial.placed.map(({ agent, x, y }, index) => (
                <AgentNode
                  key={agent.name}
                  agent={agent}
                  agentIndex={index}
                  floatDelay={index * 0.37}
                  dimmed={hovered !== null && hovered !== agent.name}
                  onSelect={onSelectAgent}
                  onHoverChange={setHovered}
                  className="agent-network__node agent-network__node--radial absolute z-10 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${(x / VIEW_WIDTH) * 100}%`, top: `${(y / radial.height) * 100}%` }}
                />
              ))}
            </div>
          )}

          {/* Grid: small screens, and large teams on any screen. */}
          <div
            className={cn(
              "agent-network__grid flex flex-col items-center gap-5",
              canUseRadial && (agents.length > 8 ? "xl:hidden" : "lg:hidden"),
            )}
          >
            {hub}
            <div className="agent-network__bus relative w-full">
              <div aria-hidden className="agent-network__conveyor mx-auto mb-4 h-1.5 w-11/12 rounded-full" />
              <div className="agent-network__grid-list grid grid-cols-[repeat(auto-fill,minmax(124px,1fr))] justify-items-center gap-3">
                {agents.map((agent, index) => (
                  <AgentNode
                    key={agent.name}
                    agent={agent}
                    floatDelay={index * 0.37}
                    dimmed={hovered !== null && hovered !== agent.name}
                    onSelect={onSelectAgent}
                    onHoverChange={setHovered}
                    className="agent-network__node agent-network__node--grid"
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
