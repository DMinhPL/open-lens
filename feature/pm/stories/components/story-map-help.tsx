"use client";

/**
 * Help dialogs for the Story Map sections, written against `computeStoryMap`
 * (core/domain/story-map.ts). When a rule changes there, update the matching text here.
 */
import { HelpEm as B, SectionHelp, type SectionHelpContent } from "@/feature/pm/components/section-help";
import { QC_PROGRESS_CREDIT } from "@/core/domain/story-map";
import { STORY_STATE_LEGEND, STORY_STATE_META } from "../story-states";

const QC_PERCENT = Math.round(QC_PROGRESS_CREDIT * 100);

const STATE_LINES = STORY_STATE_LEGEND.map((state) => (
  <>
    <B>{STORY_STATE_META[state].label}</B>: {STORY_STATE_META[state].meaning}
  </>
));

const HELP = {
  summary: {
    title: "Story Map summary",
    description: "How many User Stories are on the map, and how many are complete, need attention or are not broken down yet.",
    how: [
      "Counts each listed User Story once, whether it is at the top of an Epic or nested under a parent. Epic work is not a story, so it is not counted.",
      "A story is shown while it is unfinished, whatever the date range. A Complete story is shown only when it finished inside the selected range.",
      <>
        A story <B>finished</B> on the latest completion date of the work in its roll-up, taken from the status history (the same completion the Flow and
        Quality pages use).
      </>,
    ],
    read: ["Select a number to list those stories.", "Many Not broken down stories means planning is ahead of the work breakdown."],
    notes: ["Unfinished stories created long ago stay on the map until they are complete."],
  },
  map: {
    title: "Story Map",
    description: "A parking lot diagram drawn as a warehouse: every Epic is a rack, every User Story a shelf section on it, and every ticket a slot in that section.",
    how: [
      <>
        A story&apos;s <B>roll-up</B> is every Task, Bug and Feedback directly under it or under any of its child stories, at any depth, each
        counted once. Sub-tasks under a Task and other types do not count.
      </>,
      <>
        The section&apos;s slots are its <B>direct</B> work. Its plate shows the roll-up, so a parent reads e.g. 75% = 15 of 20 work items
        done across its child stories (count-weighted, not an average of the children&apos;s percentages).
      </>,
      <>
        Each direct work item is one <B>slot</B>. A done child is a crate <B>placed</B> in its slot, a started one an <B>outlined</B> crate, a
        not-started one an <B>empty</B> slot. A red tag marks an overdue child. Every slot filled = 100% = Complete.
      </>,
      <>
        <B>Progress</B> = (done + {QC_PERCENT}% of work in QC) ÷ eligible work in the roll-up. Done means Developed, Done, Confirmed or
        Closed. Work in Resolved or another QC status is almost done, so it counts {QC_PERCENT}% instead of nothing; it still shows as not done
        in done/total and a story is Complete only when everything is done. Only the current status counts: reopened work simply leaves QC.
        Cancelled and Rejected work is shown as cancelled and left out; with nothing eligible the progress is N/A.
      </>,
      <>
        The story&apos;s own status (Ready to Demo, Deployed Live…) is shown as a label. It does not change the progress: a story can be live
        while some of its work is still open.
      </>,
      ...STATE_LINES,
      <>
        <B>Target date</B>: the story&apos;s due date, or the latest due date in its roll-up when it has none.
      </>,
      <>
        Overdue uses the dashboard rule: a child is overdue when its Release Dev date (or due date) has passed and it is still Open, Pending or
        In Progress.
      </>,
    ],
    read: [
      "The reactor core at the top holds the whole project's charge: (done + QC credit) ÷ eligible work across every Epic, each work package once. It glows and pulses brighter and faster as it nears 100%, and energy flows up each cable into the core, in that Epic's charge colour, from every Epic battery holding any charge (above 0%, full included, where the cable also glows bright); a 0% Epic's cable stays still, and an N/A Epic's cable is dead.",
      "Each Epic is an energy battery, newest Epic first; stories without an Epic are in the No Epic battery, last. An Epic battery's charge is the Epic's whole roll-up, each work package counted once. A type tag in the work package type colours tells them apart: EPIC on Epic batteries, USER STORY on story batteries, and TASK, BUG or FEEDBACK on the work cards inside a chest.",
      "A battery charges from the bottom to its roll-up progress. The charge colour follows the level: red below 25%, orange to 49%, amber to 74%, lime to 99% and green when full. The label shows the state colour; a bolt means work is in progress and a red blink means it needs attention.",
      "Select a battery to unlock it: an Epic's top-level stories (or a story's child stories) come out as smaller batteries, newest created first; its own work (Epic work, or the story's direct work) comes out as cards linking to OpenProject, also newest created first. Unlock a child battery to go a level deeper, at any depth; the breadcrumb, Up a level or Esc go back up, and the X closes.",
      "Search only hides batteries: an Epic stays when its name or any of its stories match, marked with the matches inside, and every roll-up stays the same.",
      "A … mark means data is still loading; a ! mark means a child of the roll-up was not loaded (another project or no access), so the roll-up is incomplete.",
    ],
    notes: [
      "A story under another story is inside its parent's battery, on the same Epic.",
      "A child story that finished before the range is not counted as a story, but stays inside its unfinished parent for context.",
      "Parent links that loop between stories are reported above the batteries; those stories are shown at the top level of their Epic.",
      "The roll-up never changes a story's own status: a story at 100% may still be Ready to SAT.",
      "Tasks, Bugs or Feedback directly under an Epic are its Epic work, shown as cards when the Epic is unlocked. Work with no parent is not on this map.",
      "An Epic from another project is labelled with its name and number and tagged outside this project.",
    ],
  },
} satisfies Record<string, SectionHelpContent>;

export type StoryMapHelpTopic = keyof typeof HELP;

export function StoryMapSectionHelp({ topic }: Readonly<{ topic: StoryMapHelpTopic }>) {
  return <SectionHelp {...HELP[topic]} />;
}
