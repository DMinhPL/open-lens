import { CHART_COLORS } from "@/core/colors/chart-theme";

export const CFD_STAGES = [
  {
    key: "unknown",
    label: "Unknown stage",
    color: CHART_COLORS.navy,
    description: "Estimated finished work before its completion date.",
    statuses: [],
  },
  {
    key: "unmapped",
    label: "Unmapped status",
    color: CHART_COLORS.yellow,
    description: "Work in a status that no stage lists yet; add the status to a stage to place it.",
    statuses: [],
  },
  {
    key: "backlog",
    label: "Backlog",
    color: CHART_COLORS.slate,
    description: "Work that has not been started.",
    statuses: ["Open", "New"],
  },
  {
    key: "pending",
    label: "Pending",
    color: CHART_COLORS.orange,
    description: "Work blocked while waiting for a confirmation or decision.",
    statuses: ["Pending", "On hold"],
  },
  {
    key: "inProgress",
    label: "In Progress",
    color: CHART_COLORS.blue,
    description: "Work a developer is building or reworking.",
    statuses: ["In Progress", "Developing", "Reopen"],
  },
  {
    key: "qc",
    label: "QC",
    color: CHART_COLORS.purple,
    description: "Fixed work waiting for or under QC review.",
    statuses: ["Resolved", "In Review", "In Reviewed", "Need to Review", "Reviewed", "Testing"],
  },
  {
    key: "done",
    label: "Done",
    color: CHART_COLORS.green,
    description: "Finished work: Tasks at Developed or Done, Bugs at Confirmed.",
    statuses: ["Developed", "Done", "Confirmed", "Closed"],
  },
] as const;

export type CfdStage = (typeof CFD_STAGES)[number]["key"];

/** Stable ordering used to identify backward workflow moves. */
export const cfdStageRank: Readonly<Record<CfdStage, number>> = Object.fromEntries(
  CFD_STAGES.map((stage, index) => [stage.key, index]),
) as Record<CfdStage, number>;

export const CFD_EXCLUDED_STATUSES = ["Cancelled", "Rejected"] as const;

export const CFD_STAGE_BY_STATUS: Record<string, CfdStage> = Object.fromEntries(
  CFD_STAGES.flatMap((stage) => stage.statuses.map((status) => [status.toLowerCase(), stage.key])),
);

export const CFD_EXCLUDED_STATUS_SET = new Set(CFD_EXCLUDED_STATUSES.map((status) => status.toLowerCase()));

export function getCfdStage(statusLabel: string): CfdStage | null | undefined {
  const status = statusLabel.trim().toLowerCase();
  if (CFD_EXCLUDED_STATUS_SET.has(status)) return null;
  return CFD_STAGE_BY_STATUS[status];
}
