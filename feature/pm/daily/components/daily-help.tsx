"use client";

/**
 * Help dialogs for every Daily Monitor section, written against `computeDailyReport`
 * (core/domain/daily-report.ts), `extractDailyEvents` (daily-events.ts) and the exceptions in
 * daily-exceptions.ts. When a calculation changes there, update the matching text here.
 */
import { NO_MOVEMENT_THRESHOLD_DAYS } from "@/core/domain/daily-exceptions";
import { HelpEm as B, SectionHelp, type SectionHelpContent } from "@/feature/pm/components/section-help";

const DEADLINE = (
  <>
    The <B>deadline</B> is the Release Dev Date, or the due date when that is empty.
  </>
);

const HELP = {
  snapshot: {
    title: "Work snapshot",
    description: "How much work is open and what is due, for the selected day.",
    how: [
      <>
        <B>Remaining development</B>: Tasks, Bugs and Feedback whose development is not finished (Open, Pending or In Progress).
      </>,
      <>
        <B>Remaining mapped work</B>: every ticket of any type in an Open, Pending, In Progress or review status.
      </>,
      <>
        <B>Overdue</B>: unfinished development whose deadline is before the selected day. <B>Due today / tomorrow</B>: deadline on that day.
      </>,
      <>
        <B>Created</B>: tickets of any type created on the selected day.
      </>,
      DEADLINE,
    ],
    read: ["Start with Overdue and Due today: they are the work at risk right now."],
    notes: [
      "These use each ticket's current status. On a past day they show today's status, not the status on that day.",
      "The member filter uses the current assignee.",
      "Accepted today is not available yet: OpenProject has no final acceptance step to read.",
      "Select a number to see its tickets.",
    ],
  },
  activity: {
    title: "Today's activity",
    description: "What moved on the selected day, read from the Task, Bug and Feedback status history.",
    how: [
      <>
        <B>Started</B>: the ticket&apos;s first ever move to In Progress happened on this day.
      </>,
      <>
        <B>Dev handoffs</B>: the first move to Resolved (Bugs) or to Developed/Done (Tasks) happened on this day.
      </>,
      <>
        <B>Returned</B>: moved back to an earlier stage (for example QC → In Progress). Developed → In Reviewed is a planned re-check and does not count.
      </>,
      <>
        <B>Reopened</B>: moved to the Reopen status.
      </>,
      "The big number counts tickets; the small one counts events (a ticket can be returned twice in a day).",
    ],
    read: [
      "Started and Dev handoffs show work flowing. Returned and Reopened show rework.",
      "The small bars show the same count for the last 7 days, ending on the selected day.",
    ],
    notes: ["Days run from 00:00 to 24:00 Asia/Ho_Chi_Minh.", "Tickets without status history are not covered (see the coverage line)."],
  },
  newlyOverdue: {
    title: "Newly overdue",
    description: "Tasks, Bugs and Feedback that became overdue on the selected day.",
    how: [
      "A ticket is listed when it was not overdue at the start of the previous day but is overdue at the start of the selected day.",
      "Overdue means the deadline has passed while development is not finished.",
      DEADLINE,
      "Both the status and the deadline are read as they were at those moments, from the history.",
    ],
    read: ["These are the deadlines missed in the last day: follow them up first."],
    notes: ["Deadline source: history = the deadline was found in the history; current-only = only today's value is known, so the result is less certain."],
  },
  noMovement: {
    title: "No status movement",
    description: `Started Tasks, Bugs and Feedback whose stage has not changed for ${NO_MOVEMENT_THRESHOLD_DAYS} days or more.`,
    how: [
      "Takes started, unfinished and not cancelled Tasks, Bugs and Feedback.",
      `Lists those whose last stage change is ${NO_MOVEMENT_THRESHOLD_DAYS} or more days before the end of the selected day.`,
    ],
    read: [
      "A ticket that does not move may be blocked, waiting for someone, or too big. Ask what it needs.",
      "This is not a productivity score: comments, commits and logged time are not stage changes.",
    ],
  },
  deadlines: {
    title: "Deadlines",
    description: "Unfinished Tasks, Bugs and Feedback that are overdue, due today or due tomorrow.",
    how: [
      DEADLINE,
      "Overdue: deadline before the selected day. Due today / Due tomorrow: deadline on that day.",
      "Only development that is not finished yet is listed.",
    ],
    read: ["Overdue tickets need a new date or help; due-today tickets need to be finished today."],
    notes: ["Select a row to open the ticket in OpenProject."],
  },
  sevenDay: {
    title: "Last 7 days",
    description: "The daily activity and exceptions for the 7 days ending on the selected day.",
    how: ["Each column is one day, computed the same way as the selected day.", "A darker cell is a higher count compared with the other days in the same row."],
    read: ["Look for patterns: a day with many returns, or no movement growing day after day."],
    notes: ["Select a day to open it."],
  },
  movements: {
    title: "Movements",
    description: "Every status, assignee and deadline change on Tasks, Bugs and Feedback during the selected day.",
    how: ["Read from the OpenProject activity history, in time order.", "Owner is the current assignee; Changed by is who made the change."],
    read: ["Use it to see what actually happened today, for example before a stand-up."],
  },
} satisfies Record<string, SectionHelpContent>;

export type DailyHelpTopic = keyof typeof HELP;

/** The help button for one Daily Monitor section. */
export function DailySectionHelp({ topic }: Readonly<{ topic: DailyHelpTopic }>) {
  return <SectionHelp {...HELP[topic]} />;
}
