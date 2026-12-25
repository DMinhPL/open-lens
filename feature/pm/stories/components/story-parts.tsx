"use client";

/**
 * Small pieces shared by the Story Map batteries and the unlocked chest: how a work item fills its slot
 * (done, in QC, started, not started; D20, D38), slot order, target-date and percentage labels, the battery
 * charge colour bands (D40), and the incomplete roll-up mark (D27, D29).
 */
import { getCfdStage } from "@/core/domain/cfd-stages";
import type { StoryBox } from "@/core/domain/story-map";
import type { MemberTicketRef } from "@/core/domain/types";

/** `qc`: built and waiting for verification, almost done (D38). */
export type SlotFill = "placed" | "qc" | "outlined" | "empty";

export function slotFill(ticket: MemberTicketRef): SlotFill {
  if (ticket.statusColumn === "done") return "placed";
  if (getCfdStage(ticket.status) === "qc") return "qc";
  return ticket.statusColumn === "open" ? "empty" : "outlined";
}

const FILL_ORDER: Record<SlotFill, number> = { placed: 0, qc: 1, outlined: 2, empty: 3 };

/** Slots fill from the left: placed crates first, then outlined, then empty. */
export function orderedSlots(children: readonly MemberTicketRef[]): MemberTicketRef[] {
  return [...children].sort((a, b) => FILL_ORDER[slotFill(a)] - FILL_ORDER[slotFill(b)] || a.id - b.id);
}

const TARGET_FORMATTER = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

export function formatTargetDate(date: string | null): string {
  if (!date) return "No target date";
  const parsed = new Date(`${date}T00:00:00+07:00`);
  return Number.isNaN(parsed.getTime()) ? date : TARGET_FORMATTER.format(parsed);
}

/** Battery charge bands (D40): the fill colour follows the charge level, full = green. */
export const CHARGE_BANDS: readonly { min: number; color: string; label: string }[] = [
  { min: 100, color: "#22c55e", label: "100%" },
  { min: 75, color: "#84cc16", label: "75–99%" },
  { min: 50, color: "#eab308", label: "50–74%" },
  { min: 25, color: "#f97316", label: "25–49%" },
  { min: 0, color: "#ef4444", label: "0–24%" },
];

/** Fill colour for a charge level; null (N/A) has no fill. */
export function chargeColor(percent: number | null): string | null {
  if (percent === null) return null;
  return (CHARGE_BANDS.find((band) => percent >= band.min) ?? CHARGE_BANDS[CHARGE_BANDS.length - 1]).color;
}

/** "75%" or "N/A" when nothing is eligible (D27). */
export function percentLabel(box: Pick<StoryBox, "progressPercent">): string {
  return box.progressPercent === null ? "N/A" : `${box.progressPercent}%`;
}

/** Badge for a roll-up that cannot be trusted as complete yet: still loading, or children that were not loaded (D29). */
export function IncompleteMark({ box, loading }: Readonly<{ box: Pick<StoryBox, "missingChildren">; loading: boolean }>) {
  if (!loading && box.missingChildren === 0) return null;
  const text = loading ? "Loading: the roll-up may still change" : `${box.missingChildren} child work package${box.missingChildren === 1 ? " is" : "s are"} not loaded (another project or no access): the roll-up is incomplete`;
  return (
    <span className="story-incomplete inline-flex items-center rounded border border-amber-500/60 px-1 text-[10px] leading-4 text-amber-700 dark:text-amber-300" title={text}>
      <span aria-hidden>{loading ? "…" : "!"}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
