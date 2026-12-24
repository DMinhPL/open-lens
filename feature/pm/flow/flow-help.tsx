"use client";

/**
 * Help dialogs for every Flow Analytics section, written against `computeFlowReport`
 * (core/domain/flow-report.ts) and the lifecycle helpers it uses. When a calculation changes there,
 * update the matching text here. Every dialog uses the same four parts so they read alike:
 * what it shows → how it is calculated → how to read it → good to know.
 *
 * The cycle-time chart has its own help (feature/dashboard/components/cycle-time-chart.tsx).
 */
import type { ReactNode } from "react";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { AGING_CRITICAL_DAYS, AGING_WARNING_DAYS, LOW_CONFIDENCE_SAMPLE_SIZE } from "@/core/domain/flow-report";

type HelpContent = {
  title: string;
  description: string;
  how: ReactNode[];
  read?: ReactNode[];
  notes?: ReactNode[];
};

function HelpList({ heading, items }: Readonly<{ heading: string; items?: ReactNode[] }>) {
  if (!items?.length) return null;
  return (
    <section className="flow-help__section space-y-1.5">
      <h3 className="flow-help__heading text-xs font-semibold uppercase tracking-wide text-foreground">{heading}</h3>
      <ul className="flow-help__list list-disc space-y-1 pl-5">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function FlowHelp({ title, description, how, read, notes }: Readonly<HelpContent>) {
  return (
    <ChartHelpDialog title={title} description={description}>
      <div className="flow-help space-y-4 text-sm text-muted-foreground">
        <HelpList heading="How it is calculated" items={how} />
        <HelpList heading="How to read it" items={read} />
        {notes?.length ? (
          <div className="flow-help__notes rounded-md bg-muted p-3 text-xs">
            <p className="mb-1 font-medium text-foreground">Good to know</p>
            <ul className="list-disc space-y-1 pl-4">
              {notes.map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </ChartHelpDialog>
  );
}

const B = ({ children }: Readonly<{ children: ReactNode }>) => <span className="font-medium text-foreground">{children}</span>;

const STARTED = (
  <>
    A ticket counts as <B>started</B> once its status history shows it entering an In Progress status (In Progress, Developing or Reopen).
  </>
);

const HELP = {
  currentWip: {
    title: "Current WIP",
    description: "Tasks and Bugs that have been started and are not finished yet, right now.",
    how: [
      STARTED,
      <>
        WIP = <B>started tickets that are still unfinished</B> (the Aging rows) + <B>Start not observed</B> tickets.
      </>,
      "Finished (Developed, Done, Confirmed, Closed), Cancelled/Rejected and statuses no stage knows about are not counted.",
      "Tickets still in Open/New that were never started are backlog, not WIP.",
    ],
    read: [
      "Compare it with team size: much more WIP than people usually means multitasking and context switching.",
      "If WIP keeps rising while completions stay flat, each ticket will take longer to finish (Little's Law).",
    ],
    notes: ["A snapshot at the report time: the date range does not change it.", "User Stories are not included; see the User stories card."],
  },
  startNotObserved: {
    title: "Start not observed",
    description: "Tickets that look in progress, but whose history never shows them being started.",
    how: [
      "Counts Tasks and Bugs currently in Pending, In Progress or QC with no In Progress status in their history.",
      "Usually the ticket was created directly in a later status, or its history could not be loaded.",
    ],
    read: [
      "They are part of Current WIP, but have no start date, so they cannot appear in Aging, cycle time or item age.",
      "A high number means the aging and cycle-time figures cover less of the real work.",
    ],
    notes: ["Check the history coverage line at the top of the page: missing history raises this count."],
  },
  userStories: {
    title: "User stories",
    description: "User Stories in the project, counted but kept out of the flow metrics.",
    how: ["Counts every work package of type User Story in the project."],
    read: [
      "Flow Analytics measures Tasks and Bugs only, because User Stories follow a different status workflow.",
      "This number tells you how much work in the project these charts do not cover.",
    ],
  },
  byStage: {
    title: "By current stage",
    description: "Where the started, unfinished Tasks and Bugs sit in the workflow right now.",
    how: [
      "Each ticket's current status is mapped to a stage: Backlog (Open, New), Pending (Pending, On hold), In Progress (In Progress, Developing, Reopen) or QC (Resolved, In Review, Testing…).",
      "Bars are scaled to the largest stage; the percentage is that stage's share of the total.",
      "Only started tickets are included, the same set as the Aging table. Start-not-observed tickets are left out.",
    ],
    read: [
      "A pile-up in one stage shows a bottleneck: for example, many tickets in QC means review cannot keep up.",
      "Backlog here means work that was started and then moved back to Open/New.",
    ],
    notes: ["Select a stage to see its tickets."],
  },
  byAssignee: {
    title: "By current assignee",
    description: "Who holds the started, unfinished Tasks and Bugs right now.",
    how: [
      "Groups the same tickets as By current stage by their current assignee.",
      "Tickets with no assignee are grouped as Unassigned, shown last.",
      "Bars are scaled to the busiest person; the percentage is their share of the total.",
    ],
    read: [
      "One person holding much more than others can be a bottleneck or a sign of overload.",
      "Many Unassigned tickets in progress usually means nobody clearly owns them.",
    ],
    notes: ["Uses the assignee now, not who worked on the ticket earlier.", "Select a person to see their tickets."],
  },
  aging: {
    title: "Aging",
    description: "Every started, unfinished Task and Bug, with how long it has been sitting where it is.",
    how: [
      STARTED,
      <>
        <B>Stage age</B> = time since the ticket last entered its current stage. Comments and other field edits do not reset it; leaving and
        coming back (for example, a reopen) does.
      </>,
      <>
        <B>Item age</B> = time since the ticket was first started.
      </>,
      <>
        Flag by stage age: <B>Warning</B> from {AGING_WARNING_DAYS} days, <B>Critical</B> from {AGING_CRITICAL_DAYS} days, <B>Unknown</B> when the
        stage entry is not in the history.
      </>,
    ],
    read: [
      "Start with the Critical rows: they have not moved for two weeks or more.",
      "High item age but low stage age means the ticket keeps moving but takes long overall (for example, reopened several times).",
    ],
    notes: [
      "Ages are calendar days, including weekends, measured to the report time.",
      "Aging rows + Start not observed = Current WIP.",
      "Select a row to open the ticket in OpenProject.",
    ],
  },
  flowBalance: {
    title: "Flow balance",
    description: "Whether the team finishes work as fast as new work arrives, week by week.",
    how: [
      <>
        <B>Newly Created</B>: Tasks and Bugs created in the week, whatever their status is now. <B>Reopened</B>: tickets moved from a finished status back to an unfinished one.
      </>,
      <>
        <B>Completed</B>: tickets now in a finished status whose completion date (from status history when available) falls in the week. <B>Cancelled</B>: tickets moved to Cancelled or Rejected.
      </>,
      <>
        Weekly net = Newly Created + Reopened − Completed − tickets cancelled while unfinished. <B>+</B> means unfinished work grew.
      </>,
      <>
        Verdict uses Completed ÷ (Newly Created + Reopened) over the range: 110% or more <B>Reducing backlog</B>, 90–110% <B>Keeping pace</B>, below 90%{" "}
        <B>Falling behind</B>.
      </>,
    ],
    read: [
      "Bars above the line taller than bars below, week after week, means the team is not keeping up.",
      "In the cumulative chart, a widening gap between Arrived and Completed is backlog building up; a closing gap means the team is catching up.",
      "Regular orange (Reopened) bars point to quality problems: finished work coming back.",
    ],
    notes: [
      "Weeks start on Monday (Asia/Ho_Chi_Minh). The first and last weeks may be partial (faded, marked *).",
      "A ticket is counted once per series per week, even if it was reopened twice.",
      "Select a bar to see its tickets.",
    ],
  },
  netMovement: {
    title: "Net backlog movement",
    description: "How the number of unfinished tickets changed each week, cross-checked against the weekly events.",
    how: [
      "Start / End = unfinished tickets (Backlog + Pending + In Progress + QC + unknown) at the start and end of the week, from the daily cumulative flow snapshots.",
      "Net = End − Start.",
      "Reconciliation = Newly Created − Completed + Reopened − cancelled while unfinished, from the same events as Flow balance.",
      "Difference = Net − Reconciliation. It should be 0.",
    ],
    read: [
      "Positive Net weeks grow the backlog; negative weeks shrink it. The line under the table shows the trend.",
      "A non-zero Difference (⚠) means the two ways of counting disagree, usually because of missing or unusual status history. Treat that week with care.",
    ],
  },
  timeInStatus: {
    title: "Time in status",
    description: "How long Tasks and Bugs stay in each stage (residence time), not how many hours people worked on them.",
    how: [
      "For each ticket and stage: all time spent in that stage, with repeat visits added up.",
      "Only time inside the selected range counts; a stay still open counts up to the end of the range.",
      "Then per type and stage: Typical (P50) and P85 over the tickets that spent some time in the stage inside the range, using the nearest-rank rule. A ticket that left the stage before the range starts is not counted.",
    ],
    read: [
      "The stage with the longest typical stay is where work waits the most.",
      "A long pale P85 tail means some tickets get stuck there much longer than usual.",
    ],
    notes: [
      "Calendar time: nights, weekends and waiting all count.",
      `Low sample = fewer than ${LOW_CONFIDENCE_SAMPLE_SIZE} tickets; one slow ticket can move the numbers a lot.`,
      "Tickets with no status history, or an unknown starting status, are not counted (listed under each panel).",
    ],
  },
  timeInPending: {
    title: "Time in Pending",
    description: "How long Tasks and Bugs sat in Pending or On hold during the range.",
    how: [
      "For each ticket: all time in Pending/On hold inside the selected range, repeat visits added up.",
      "Only tickets with some Pending time are listed. Median and P85 per type use the nearest-rank rule.",
      `Confidence is Low when fewer than ${LOW_CONFIDENCE_SAMPLE_SIZE} tickets were in Pending.`,
    ],
    read: [
      "Long Pending times show work waiting on someone outside the team: a decision, a confirmation or another team.",
      "It is residence only: OpenLens does not know why a ticket was pending, so it is not a blocker count.",
    ],
  },
} satisfies Record<string, HelpContent>;

export type FlowHelpTopic = keyof typeof HELP;

/** The help button for one Flow Analytics section. */
export function FlowSectionHelp({ topic }: Readonly<{ topic: FlowHelpTopic }>) {
  return <FlowHelp {...HELP[topic]} />;
}
