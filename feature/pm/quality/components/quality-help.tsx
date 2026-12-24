"use client";

/**
 * Help dialogs for every Quality Analytics section, written against `computeQualityReport`
 * (core/domain/quality-report.ts). When a calculation changes there, update the matching text here.
 */
import { HelpEm as B, SectionHelp, type SectionHelpContent } from "@/feature/pm/components/section-help";

const HELP = {
  bugBalance: {
    title: "Bugs created vs resolved",
    description: "Whether the team fixes Bugs as fast as new ones are reported, week by week.",
    how: [
      <>
        <B>Created</B>: Bugs created in the week, whatever their status is now (the same count as Flow balance → Newly Created, Bugs only).
      </>,
      <>
        <B>Resolved</B>: Bugs whose completion (Done, Developed, Confirmed or Closed) is found in the status history and falls in the week.
      </>,
      <>
        The pill on top of each week is <B>Created − Resolved</B>: <B>+</B> means more Bugs came in than were fixed.
      </>,
      <>
        Verdict uses Resolved ÷ Created over the range: 110% or more <B>Reducing Bug backlog</B>, 90–110% <B>Keeping pace</B>, below 90% <B>Falling behind</B>.
      </>,
    ],
    read: [
      "Bars above the line taller than bars below, week after week, means Bugs are piling up.",
      "A spike of created Bugs right after a release points at that release.",
    ],
    notes: [
      "Weeks start on Monday (Asia/Ho_Chi_Minh). The first and last weeks may be partial (faded, marked *).",
      "Cancelled or Rejected Bugs are not counted as resolved, so the net is not exactly the change in the Bug backlog.",
      "Bugs completed without a status history entry are not counted as resolved.",
      "Hover a week to enlarge its bars; select a bar to see its Bugs.",
    ],
  },
  bugBacklog: {
    title: "Open Bugs by priority",
    description: "Every unfinished Bug right now, grouped by its priority.",
    how: [
      "Counts Bugs that are not finished (Done, Developed, Confirmed, Closed) and not Cancelled or Rejected.",
      "Groups them by the priority set in OpenProject; Bugs without one are shown as No priority.",
      "Rows go from most to least urgent; the bar is scaled to the biggest group and the percentage is its share of all open Bugs.",
    ],
    read: [
      "Look at the top rows first: urgent Bugs still open are the biggest quality risk.",
      "A large No priority group means Bugs are not being triaged.",
    ],
    notes: ["A snapshot at the report time: the date range does not change it.", "Select a row to see its Bugs."],
  },
  resolution: {
    title: "Bug resolution time",
    description: "How long it takes to fix a Bug, for the Bugs resolved in the range.",
    how: [
      "Takes the Bugs resolved in the range (completion found in the status history).",
      <>
        <B>Lead time</B> = creation → completion: everything the reporter waits, including time in the backlog.
      </>,
      <>
        <B>Cycle time</B> = first In Progress → completion: how long the fix takes once someone starts it.
      </>,
      <>
        <B>Typical (P50)</B> and <B>P85</B> use the nearest-rank rule: sort the days and take the value at rank ⌈p × n⌉.
      </>,
    ],
    read: [
      "P50: half of the Bugs were fixed within this many days. P85: most Bugs were, only 15% took longer.",
      "A big gap between lead and cycle time means Bugs wait a long time before anyone starts on them.",
    ],
    notes: [
      "Calendar days, including weekends.",
      "Low sample = fewer than 5 Bugs; one slow Bug can move the numbers a lot.",
      "Bugs whose start (In Progress) is not in the history are left out of cycle time only.",
    ],
  },
  reopen: {
    title: "Reopen rate",
    description: "How often finished Tasks, Bugs and Feedback come back within 14 days.",
    how: [
      "Takes Tasks, Bugs and Feedback whose first move into a finished status (Done, Developed, Confirmed, Closed) happened in the range.",
      <>
        A ticket is <B>reopened</B> if, within 14 days of that completion, it moved from a finished status back to an unfinished one.
      </>,
      <>
        Tickets completed less than 14 days before the end of the range are <B>still in the window</B>: it is too early to tell, so they are
        not counted yet.
      </>,
      "Rate = reopened ÷ completed tickets that are past the 14-day window.",
    ],
    read: [
      "A low rate means finished work stays finished. A rising rate means work is closed before it is really done.",
      "Open the reopened tickets to see whether they share a feature, a person or a release.",
    ],
    notes: ["Developed → In Reviewed is a planned re-check, not a reopen.", "Select any number to see its tickets."],
  },
  firstPass: {
    title: "First-pass acceptance",
    description: "How often a Task, Bug or Feedback passes QC the first time it is checked.",
    how: [
      "Takes Tasks, Bugs and Feedback whose first move into QC (Resolved, In Review, Testing…) happened in the range.",
      <>
        After that first QC entry: if the next decision moves it to a finished status, it <B>passed</B>; if it moves it back to an earlier stage
        (In Progress, Pending, Backlog), it was <B>returned</B>.
      </>,
      "Pass rate = passed ÷ (passed + returned).",
      <>
        <B>No decision</B>: still waiting in QC. <B>Too recent</B>: entered QC in the last 7 days of the range, so the decision may still come.
      </>,
    ],
    read: [
      "A high pass rate means work reaches QC ready. Many returns mean rework: work goes back and forth.",
      "Compare Tasks with Bugs: Bug fixes that fail QC often mean the cause was not found the first time.",
    ],
    notes: ["Developed → In Reviewed is a re-check, not a decision.", "Select any number to see its tickets."],
  },
  notMeasurable: {
    title: "Not measurable yet",
    description: "Quality metrics OpenLens cannot compute from the data OpenProject has today.",
    how: [
      <>
        <B>Confirmed defect rate</B> needs each Bug linked to the ticket that caused it.
      </>,
      <>
        <B>Escaped defect rate</B> needs the Environment field (where the Bug was found) filled on Bugs.
      </>,
      <>
        <B>Rework effort ratio</B> needs logged hours marked as rework.
      </>,
    ],
    read: ["Once the team records this information in OpenProject, these metrics can be added."],
  },
} satisfies Record<string, SectionHelpContent>;

export type QualityHelpTopic = keyof typeof HELP;

/** The help button for one Quality Analytics section. */
export function QualitySectionHelp({ topic }: Readonly<{ topic: QualityHelpTopic }>) {
  return <SectionHelp {...HELP[topic]} />;
}
