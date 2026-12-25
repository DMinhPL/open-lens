import { CHART_COLORS } from "@/core/colors/chart-theme";
import type { StoryBox, StoryBoxState } from "@/core/domain/story-map";
import type { MemberTicketRef } from "@/core/domain/types";

/** Label, colour and one-line meaning of each Story Map battery state (spec D10). Shared by batteries, tiles, legend and help. */
export const STORY_STATE_META: Record<StoryBoxState, { label: string; color: string; meaning: string }> = {
  attention: {
    label: "Needs attention",
    color: CHART_COLORS.red,
    meaning: "Work in the roll-up is overdue, or the story's target date has passed and it is not complete.",
  },
  complete: { label: "Complete", color: CHART_COLORS.green, meaning: "Every eligible work item in the roll-up is done (fully charged)." },
  inProgress: { label: "In progress", color: CHART_COLORS.blue, meaning: "Work has started, not all of it is done." },
  notStarted: { label: "Not started", color: CHART_COLORS.slate, meaning: "No work item is done or in progress yet." },
  notBrokenDown: {
    label: "Not broken down",
    color: "#a1a1aa",
    meaning: "No eligible Task, Bug or Feedback in the roll-up (none yet, or all Cancelled / Rejected): progress is N/A.",
  },
};

/** Legend order: the way work moves, with the two flags last. */
export const STORY_STATE_LEGEND: readonly StoryBoxState[] = ["notStarted", "inProgress", "complete", "attention", "notBrokenDown"];

const STATUS_COLUMN: Record<StoryBoxState, MemberTicketRef["statusColumn"]> = {
  attention: "active",
  complete: "done",
  inProgress: "active",
  notStarted: "open",
  notBrokenDown: "open",
};

/** A story battery as a row of the ticket-list dialog, so the summary tiles can list stories. */
export function storyAsTicket(box: StoryBox): MemberTicketRef {
  return {
    id: box.id,
    subject: box.title,
    type: "User Story",
    status: box.releaseStatus ?? STORY_STATE_META[box.state].label,
    deadline: box.targetDate,
    typeColumn: "other",
    statusColumn: STATUS_COLUMN[box.state],
    overdue: box.overdue,
  };
}
