"use client";

/**
 * Energy batteries (spec D33, D36). A User Story is a vertical battery cell: a terminal cap, a body that
 * charges from the bottom to the story's roll-up progress in its state colour, charge segments, a bolt
 * while work is in progress and a red blink when it needs attention; its label sits underneath. An Epic
 * is a big battery too (D37) that unlocks into its stories. Selecting a battery unlocks it like a chest (D34).
 */
import type { CSSProperties } from "react";
import { LockIcon, ZapIcon } from "lucide-react";
import type { StoryBox } from "@/core/domain/story-map";
import { cn } from "@/core/utils";
import { STORY_STATE_META } from "../story-states";
import { boxTypeLabel, chargeColor, formatCreatedDate, formatTargetDate, IncompleteMark, percentLabel, TypeTag } from "./story-parts";

/** Charge segments drawn on a cell: one line every 20%. */
const SEGMENTS = "repeating-linear-gradient(to top, transparent 0 calc(20% - 1.5px), rgb(0 0 0 / 0.28) calc(20% - 1.5px) 20%)";

interface StoryBatteryProps {
  box: StoryBox;
  onOpen: (box: StoryBox, source: HTMLElement) => void;
  /** `lg` on a rack, `md` inside an opened chest. */
  size?: "lg" | "md";
  loading?: boolean;
  /** The story itself matches the search. */
  matched?: boolean;
  /** Stories below it match the search. */
  matchesInside?: number;
  /** Small tag on the label, e.g. "outside this project". */
  tag?: string;
}

export function StoryBattery({ box, onOpen, size = "lg", loading = false, matched = false, matchesInside = 0, tag }: Readonly<StoryBatteryProps>) {
  const meta = STORY_STATE_META[box.state];
  const percentText = percentLabel(box);
  const level = box.progressPercent ?? 0;
  // The fill follows the charge level (D40); the state stays on the label colour and the attention blink.
  const fillColor = chargeColor(box.progressPercent);
  const childStories = box.childStoryIds.length;
  const directWork = box.direct.total;
  const charging = box.state === "inProgress" || box.state === "attention";
  const idle = box.state === "notStarted" || box.state === "notBrokenDown";
  const isEpic = box.kind === "epic";
  const created = formatCreatedDate(box.createdAt);
  const showId = box.kind === "story" || (isEpic && box.id > 0);
  const contents = [
    childStories ? `${childStories} ${isEpic ? "" : "child "}stor${childStories === 1 ? "y" : "ies"}` : null,
    directWork ? `${directWork} ${isEpic ? "Epic" : "direct"} work item${directWork === 1 ? "" : "s"}` : null,
  ].filter(Boolean);

  return (
    <button
      type="button"
      data-story-section={box.key}
      data-story-battery={box.id}
      onClick={(event) => onOpen(box, event.currentTarget)}
      aria-haspopup="dialog"
      aria-label={`${box.title === boxTypeLabel(box) ? "" : `${boxTypeLabel(box)} `}${showId ? `${box.title} #${box.id}` : box.title}: ${meta.label}, charged ${box.total ? `${percentText}, ${box.done} of ${box.total} work items done` : "N/A, no eligible work"}${contents.length ? `. Contains ${contents.join(" and ")}` : ""}. Unlock.`}
      style={{ "--battery-color": meta.color } as CSSProperties}
      className={cn(
        "story-battery group relative flex min-w-0 flex-col items-center gap-2 rounded-xl border bg-card/80 text-center transition-[translate,box-shadow] hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        size === "lg" ? "p-3 pt-4" : "p-2.5",
        `story-battery--${box.state}`,
        box.kind === "epicWork" && "border-dashed",
        isEpic && "story-battery--epic border-2",
        matched && "ring-2 ring-primary/60",
      )}
    >
      <span className="story-battery__cell relative flex flex-col items-center">
        <span aria-hidden data-battery-cap className={cn("story-battery__cap rounded-t-sm border-2 border-b-0 border-zinc-500/70 bg-zinc-300 dark:bg-zinc-700", isEpic ? "h-2.5 w-10" : size === "lg" ? "h-2 w-6" : "h-1.5 w-4")} />
        <span
          className={cn(
            "story-battery__body relative overflow-hidden rounded-md border-2 border-zinc-500/70 bg-zinc-200/60 p-[3px] dark:bg-zinc-900/80",
            isEpic ? "h-32 w-24" : size === "lg" ? "h-28 w-16" : "h-20 w-12",
            idle && "opacity-70",
          )}
        >
          <span className="story-battery__chamber relative block size-full overflow-hidden rounded-[3px] bg-muted/60">
            {level > 0 ? (
              <span
                aria-hidden
                className={cn("story-battery__fill absolute inset-x-0 bottom-0 overflow-hidden rounded-[2px]", charging && "story-battery__fill--charging")}
                style={{
                  height: `${level}%`,
                  backgroundColor: fillColor ?? undefined,
                  boxShadow: `0 0 10px ${fillColor}`,
                }}
              />
            ) : null}
            <span aria-hidden className="absolute inset-0" style={{ backgroundImage: SEGMENTS }} />
            <span className="story-battery__level absolute inset-0 grid place-items-center">
              <span className={cn("font-number font-semibold text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.8)]", size === "lg" ? "text-sm" : "text-[11px]")}>{percentText}</span>
            </span>
          </span>
        </span>
        {charging ? (
          <span aria-hidden className="story-battery__bolt absolute -left-2 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full border bg-card shadow" style={{ color: meta.color }}>
            <ZapIcon className="size-3 fill-current" />
          </span>
        ) : null}
        {contents.length ? (
          <span aria-hidden className="story-battery__lock absolute -bottom-1 -right-2 grid size-5 place-items-center rounded-full border bg-card text-muted-foreground shadow group-hover:text-foreground">
            <LockIcon className="size-3" />
          </span>
        ) : null}
      </span>

      <span className="story-battery__label flex w-full min-w-0 flex-col items-center gap-0.5">
        <TypeTag type={boxTypeLabel(box)} />
        <span className={cn("story-battery__title line-clamp-2 leading-snug", size === "lg" ? "text-sm" : "text-xs")} title={box.title}>
          {box.title}
        </span>
        <span className="story-battery__meta flex flex-wrap items-center justify-center gap-x-1.5 text-[11px] text-muted-foreground">
          {showId ? <span className="font-number">#{box.id}</span> : null}
          <span style={{ color: meta.color }}>{meta.label}</span>
          {tag ? <span className="rounded border border-dashed px-1 text-[10px]">{tag}</span> : null}
          {box.releaseStatus ? <span>· {box.releaseStatus}</span> : null}
          {!box.listed ? <span>· finished earlier</span> : null}
        </span>
        <span className="story-battery__counts flex flex-wrap items-center justify-center gap-x-1.5 text-[11px] text-muted-foreground">
          {box.total ? (
            <span>
              <span className="font-number text-foreground">{box.done}/{box.total}</span> done
            </span>
          ) : (
            <span>no work yet</span>
          )}
          {box.inQc ? (
            <span>
              · <span className="font-number">{box.inQc}</span> in QC
            </span>
          ) : null}
          {box.overdueCount ? (
            <span className="text-red-600 dark:text-red-400">
              · <span className="font-number">{box.overdueCount}</span> overdue
            </span>
          ) : null}
          <IncompleteMark box={box} loading={loading} />
        </span>
        {contents.length ? <span className="story-battery__contents text-[10px] text-muted-foreground">{contents.join(" · ")}</span> : null}
        {matchesInside > 0 ? (
          <span className="story-battery__match-inside rounded-full bg-primary/15 px-1.5 text-[10px] text-primary">
            <span className="font-number">{matchesInside}</span> match{matchesInside === 1 ? "" : "es"} inside
          </span>
        ) : null}
        {size === "lg" ? <span className={cn("text-[10px] text-muted-foreground", box.overdue && "text-red-600 dark:text-red-400")}>{formatTargetDate(box.targetDate)}</span> : null}
        {created ? (
          <span className="story-battery__created text-[10px] text-muted-foreground" title={`Created ${created}`}>
            Created <span className="font-number">{created}</span>
          </span>
        ) : null}
      </span>
    </button>
  );
}
