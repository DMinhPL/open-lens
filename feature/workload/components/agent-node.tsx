"use client";

import type { CSSProperties } from "react";
import { FlameIcon } from "lucide-react";
import { getTypeColor } from "@/core/colors/type-colors";
import { cn } from "@/core/utils";
import type { AgentState, WorkloadAgent } from "@/feature/workload/agent-roster";

export const AGENT_STATE_STYLE: Record<AgentState, { label: string; color: string; text: string }> = {
  working: { label: "Working", color: "#10b981", text: "text-emerald-600 dark:text-emerald-400" },
  queued: { label: "Queued", color: "#f59e0b", text: "text-amber-600 dark:text-amber-400" },
  overdue: { label: "Overdue", color: "#ef4444", text: "text-red-600 dark:text-red-400" },
};

interface AgentNodeProps {
  agent: WorkloadAgent;
  /** Position on the radial map; lets the network find this node for its GSAP animations. */
  agentIndex?: number;
  /** Seconds to offset the idle float, so nodes don't bob in step. */
  floatDelay: number;
  dimmed: boolean;
  onSelect: (agent: WorkloadAgent) => void;
  onHoverChange: (name: string | null) => void;
  className?: string;
  style?: CSSProperties;
}

/** One person in the agent network: orb with a Task/Bug/Feedback ring, tickets left, and a live state badge. */
export function AgentNode({ agent, agentIndex, floatDelay, dimmed, onSelect, onHoverChange, className, style }: Readonly<AgentNodeProps>) {
  const state = AGENT_STATE_STYLE[agent.state];
  const taskShare = agent.left === 0 ? 100 : (agent.taskCount / agent.left) * 100;
  const bugEnd = agent.left === 0 ? 100 : taskShare + (agent.bugCount / agent.left) * 100;
  const ring = `conic-gradient(${getTypeColor("Task")} 0 ${taskShare}%, ${getTypeColor("Bug")} ${taskShare}% ${bugEnd}%, ${getTypeColor("Feedback")} ${bugEnd}% 100%)`;

  return (
    <button
      type="button"
      data-agent-index={agentIndex}
      onClick={() => onSelect(agent)}
      onMouseEnter={() => onHoverChange(agent.name)}
      onMouseLeave={() => onHoverChange(null)}
      onFocus={() => onHoverChange(agent.name)}
      onBlur={() => onHoverChange(null)}
      aria-label={`${agent.name}: ${agent.left} left (${agent.taskCount} tasks, ${agent.bugCount} bugs, ${agent.feedbackCount} feedback), ${state.label.toLowerCase()}. Show tickets.`}
      className={cn(
        "agent-node group flex w-[124px] flex-col items-center gap-1.5 rounded-2xl border bg-card/85 px-2 pb-2.5 pt-3 text-center shadow-sm backdrop-blur-md transition-[opacity,box-shadow,border-color] duration-300 outline-none hover:shadow-lg focus-visible:ring-2 focus-visible:ring-ring",
        `agent-node--${agent.state}`,
        agent.busiest && "agent-node--busiest border-orange-400/60",
        dimmed && "agent-node--dimmed opacity-40",
        className,
      )}
      style={{ ...style, ["--agent-glow" as string]: `${state.color}66` }}
    >
      <span className="agent-node__float flex flex-col items-center gap-1.5" style={{ animationDelay: `${floatDelay}s` }}>
        <span className="agent-node__orb relative grid size-14 place-items-center">
          {agent.state === "working" && (
            <span
              aria-hidden
              className="agent-node__spinner absolute -inset-1.5 rounded-full border-2 border-dashed border-emerald-500/60 motion-safe:animate-[spin_6s_linear_infinite]"
            />
          )}
          <span aria-hidden className="agent-node__ring absolute inset-0 rounded-full" style={{ background: ring }} />
          <span className="agent-node__core agent-node__glow relative grid size-[46px] place-items-center rounded-full bg-card text-sm font-semibold tracking-wide">
            {agent.initials}
          </span>
          <span
            aria-hidden
            className="agent-node__status-dot absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-card"
            style={{ backgroundColor: state.color }}
          />
          {agent.busiest && (
            <span className="agent-node__busiest absolute -left-2 -top-2 grid size-5 place-items-center rounded-full bg-orange-500 text-white shadow">
              <FlameIcon className="agent-node__busiest-icon size-3" aria-hidden />
            </span>
          )}
        </span>

        <span className="agent-node__name w-full truncate text-xs font-medium" title={agent.name}>
          {agent.name}
        </span>

        <span className="agent-node__left flex items-baseline gap-1">
          <span className="agent-node__left-count text-xl font-bold leading-none tabular-nums font-number">{agent.left}</span>
          <span className="agent-node__left-label text-[11px] text-muted-foreground">left</span>
        </span>

        <span className="agent-node__split flex items-center gap-2 text-[11px] tabular-nums font-number text-muted-foreground">
          <span className="agent-node__split-item agent-node__split-item--task flex items-center gap-1">
            <span aria-hidden className="agent-node__split-dot size-2 rounded-full" style={{ backgroundColor: getTypeColor("Task") }} />
            {agent.taskCount}
          </span>
          <span className="agent-node__split-item agent-node__split-item--bug flex items-center gap-1">
            <span aria-hidden className="agent-node__split-dot size-2 rounded-full" style={{ backgroundColor: getTypeColor("Bug") }} />
            {agent.bugCount}
          </span>
          {agent.feedbackCount > 0 ? (
            <span className="agent-node__split-item agent-node__split-item--feedback flex items-center gap-1">
              <span aria-hidden className="agent-node__split-dot size-2 rounded-full" style={{ backgroundColor: getTypeColor("Feedback") }} />
              {agent.feedbackCount}
            </span>
          ) : null}
        </span>

        <span className={cn(`agent-node__state agent-node__state--${agent.state} text-[10px] font-semibold uppercase tracking-wider`, state.text)}>
          {agent.state === "working"
            ? `${state.label} · ${agent.activeCount}`
            : agent.state === "overdue"
              ? `${state.label} · ${agent.overdueCount}`
              : state.label}
        </span>
      </span>
    </button>
  );
}
