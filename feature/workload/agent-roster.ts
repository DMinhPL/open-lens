import type { TaskBugWorkloadEntry } from "@/core/domain/types";

/** What an agent is doing right now, derived from its unfinished tickets. */
export type AgentState = "working" | "queued" | "overdue";

/** One person (or priority/project group) in the agent network, with the counts its node shows. */
export interface WorkloadAgent {
  entry: TaskBugWorkloadEntry;
  name: string;
  initials: string;
  left: number;
  taskCount: number;
  bugCount: number;
  feedbackCount: number;
  activeCount: number; // In Progress
  waitingCount: number; // Open or Pending
  overdueCount: number;
  state: AgentState;
  /** Load relative to the busiest agent, 0–1. */
  load: number;
  busiest: boolean;
}

export interface AgentRosterTotals {
  left: number;
  taskCount: number;
  bugCount: number;
  feedbackCount: number;
  activeCount: number;
  overdueCount: number;
  agentCount: number;
}

function toInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** Turns workload entries into agent nodes, busiest first, plus network-wide totals. */
export function buildAgentRoster(entries: TaskBugWorkloadEntry[]): {
  agents: WorkloadAgent[];
  totals: AgentRosterTotals;
} {
  const maxLeft = Math.max(1, ...entries.map((entry) => entry.taskCount + entry.bugCount + entry.feedbackCount));

  const agents = entries
    .map((entry): WorkloadAgent => {
      const tickets = entry.tickets ?? [];
      const activeCount = tickets.filter((ticket) => ticket.statusColumn === "active").length;
      const overdueCount = tickets.filter((ticket) => ticket.overdue).length;
      const left = entry.taskCount + entry.bugCount + entry.feedbackCount;
      return {
        entry,
        name: entry.key,
        initials: toInitials(entry.key),
        left,
        taskCount: entry.taskCount,
        bugCount: entry.bugCount,
        feedbackCount: entry.feedbackCount,
        activeCount,
        waitingCount: Math.max(0, left - activeCount),
        overdueCount,
        state: overdueCount > 0 ? "overdue" : activeCount > 0 ? "working" : "queued",
        load: left / maxLeft,
        busiest: false,
      };
    })
    .sort((a, b) => b.left - a.left || a.name.localeCompare(b.name));

  if (agents.length > 0 && agents[0].left > 0) agents[0].busiest = true;

  const totals = agents.reduce<AgentRosterTotals>(
    (sum, agent) => ({
      left: sum.left + agent.left,
      taskCount: sum.taskCount + agent.taskCount,
      bugCount: sum.bugCount + agent.bugCount,
      feedbackCount: sum.feedbackCount + agent.feedbackCount,
      activeCount: sum.activeCount + agent.activeCount,
      overdueCount: sum.overdueCount + agent.overdueCount,
      agentCount: sum.agentCount + 1,
    }),
    { left: 0, taskCount: 0, bugCount: 0, feedbackCount: 0, activeCount: 0, overdueCount: 0, agentCount: 0 },
  );

  return { agents, totals };
}
