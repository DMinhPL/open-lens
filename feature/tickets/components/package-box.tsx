"use client";

import { memo } from "react";
import { getTypeColor } from "@/core/colors/type-colors";
import type { WorkPackage } from "@/core/domain/types";
import { getReleaseDevUrgency, getReleaseDevUrgencyLabel } from "@/core/domain/work-package-filters";
import { cn } from "@/core/utils";
import { getHandlingClass } from "@/feature/tickets/warehouse-zones";

/** How boxes are drawn: labelled parcels you can read, or tiny compact boxes for an overview. */
export type BoxDensity = "labelled" | "compact";

interface PackageBoxProps {
  workPackage: WorkPackage;
  density: BoxDensity;
  active: boolean;
  onOpen: (workPackage: WorkPackage) => void;
  onInspect: (id: number | null) => void;
}

function toInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "–";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/**
 * One ticket as a parcel. Labelled: a tile with type tape, #id, subject and the handler's initials.
 * Compact: a small box in the type colour, stacked on a pallet. Both get a red/amber outline when the
 * ship-by date is late or close, and a corner dot for Express/Priority handling.
 */
export const PackageBox = memo(function PackageBox({ workPackage, density, active, onOpen, onInspect }: Readonly<PackageBoxProps>) {
  const urgency = getReleaseDevUrgency(workPackage);
  const priority = workPackage.priorityLabel ?? workPackage.priority;
  const handling = getHandlingClass(priority);
  const typeColor = getTypeColor(workPackage.type);
  const handler = workPackage.assignee || "Unassigned";

  const shared = {
    type: "button" as const,
    "data-flip-id": `box-${workPackage.id}`,
    onClick: () => onOpen(workPackage),
    onMouseEnter: () => onInspect(workPackage.id),
    onFocus: () => onInspect(workPackage.id),
    "aria-label": `#${workPackage.id} ${workPackage.subject} (${workPackage.type}, ${priority} priority, ${handler}${getReleaseDevUrgencyLabel(urgency)})`,
  };

  // Alarm badge for late parcels: "!" when overdue, a clock-dot when the ship-by date is close.
  const alarmBadge = urgency && (
    <span
      aria-hidden
      className={cn(
        "warehouse-box__alarm absolute -left-1.5 -top-1.5 z-10 grid size-3.5 place-items-center rounded-full border border-background text-[9px] font-black leading-none text-white shadow",
        urgency === "overdue" ? "warehouse-box__alarm--overdue bg-red-600" : "warehouse-box__alarm--soon bg-amber-500",
      )}
    >
      {urgency === "overdue" ? "!" : ""}
    </span>
  );

  const handlingDot = (handling === "express" || handling === "priority") && (
    <span
      aria-hidden
      className={cn(
        "warehouse-box__handling absolute -right-1 -top-1 size-2.5 rounded-full border-2 border-background",
        handling === "express" ? "warehouse-box__handling--express bg-red-500" : "warehouse-box__handling--priority bg-orange-400",
      )}
    />
  );

  if (density === "compact") {
    // Two layers: GSAP (Flip moves, overdue shake) only ever transforms the outer button, and the
    // hover zoom lives on the inner body. Zooming the button itself let GSAP read the CSS `scale`
    // mid-hover and keep it inline, leaving a box stuck at 1.5×.
    return (
      <button
        {...shared}
        className={cn(
          "warehouse-box warehouse-box--compact group/box relative size-5 rounded-[3px] outline-none hover:z-10 focus-visible:z-10",
          `warehouse-box--${handling}`,
          urgency && `warehouse-box--${urgency}`,
          urgency === "overdue" && "ring-2 ring-red-500 ring-offset-1 ring-offset-background",
          urgency === "soon" && "ring-2 ring-amber-400 ring-offset-1 ring-offset-background",
          active && "warehouse-box--active z-10",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "warehouse-box__body absolute inset-0 rounded-[3px] shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-[scale] duration-150 group-hover/box:scale-150 group-focus-visible/box:scale-150 group-focus-visible/box:outline-2 group-focus-visible/box:outline-ring",
            // The box last pointed at (shown in the manifest) gets an outline, not a lasting zoom.
            active && "warehouse-box__body--active outline-2 outline-offset-2 outline-primary",
          )}
          style={{ backgroundColor: typeColor }}
        >
          <span
            className={cn(
              "warehouse-box__tape absolute inset-y-0 left-1/2 -translate-x-1/2",
              urgency === "overdue" ? "warehouse-box__tape--hazard w-[5px]" : "w-[3px] bg-white/45",
            )}
          />
          {alarmBadge}
          {handlingDot}
        </span>
      </button>
    );
  }

  return (
    <button
      {...shared}
      className={cn(
        "warehouse-box warehouse-box--labelled relative flex h-[60px] w-full min-w-0 overflow-visible rounded-md border border-amber-900/15 bg-[#fbf6ee] text-left shadow-sm outline-none transition-[translate,box-shadow] duration-150 hover:z-10 hover:-translate-y-0.5 hover:shadow-md focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring dark:border-amber-200/10 dark:bg-[#231f1b]",
        `warehouse-box--${handling}`,
        urgency && `warehouse-box--${urgency}`,
        urgency === "overdue" && "border-red-500 ring-1 ring-red-500",
        urgency === "soon" && "border-amber-400 ring-1 ring-amber-400",
        active && "warehouse-box--active z-10 -translate-y-0.5 shadow-md ring-2 ring-primary",
      )}
    >
      {/* Packing tape down the side, in the ticket type's colour. */}
      <span
        aria-hidden
        className={cn("warehouse-box__tape w-1.5 shrink-0 rounded-l-[5px]", urgency === "overdue" && "warehouse-box__tape--hazard")}
        style={urgency === "overdue" ? undefined : { backgroundColor: typeColor }}
      />
      <span className="warehouse-box__label flex min-w-0 flex-1 flex-col gap-0.5 px-1.5 py-1">
        <span className="warehouse-box__label-top flex items-center gap-1">
          <span className="warehouse-box__id font-number text-[10px] font-bold leading-none tracking-wide">#{workPackage.id}</span>
          {urgency && (
            <span
              className={cn(
                "warehouse-box__late-tag rounded-sm px-1 py-px text-[8px] font-extrabold uppercase leading-none tracking-wider text-white",
                urgency === "overdue" ? "warehouse-box__late-tag--overdue bg-red-600" : "warehouse-box__late-tag--soon bg-amber-500",
              )}
            >
              {urgency === "overdue" ? "Late" : "Soon"}
            </span>
          )}
          <span
            className="warehouse-box__handler ml-auto grid size-4 shrink-0 place-items-center rounded-full bg-foreground/10 text-[8px] font-semibold"
            title={handler}
          >
            {toInitials(workPackage.assignee)}
          </span>
        </span>
        <span className="warehouse-box__subject line-clamp-2 text-[11px] leading-tight" title={workPackage.subject}>
          {workPackage.subject}
        </span>
      </span>
      {alarmBadge}
      {handlingDot}
    </button>
  );
});
