"use client";

import type { KeyboardEvent } from "react";
import { ClockIcon, SirenIcon, TruckIcon, UserIcon } from "lucide-react";
import { getTypeColor } from "@/core/colors/type-colors";
import type { WorkPackage } from "@/core/domain/types";
import { getReleaseDevUrgency, getReleaseDevUrgencyLabel } from "@/core/domain/work-package-filters";
import { cn, formatDateDDMMYYYY } from "@/core/utils";
import {
  barcodeBars,
  daysUntilShipBy,
  describeShipBy,
  getHandlingClass,
  type HandlingClass,
} from "@/feature/tickets/warehouse-zones";

const HANDLING_STAMP: Record<HandlingClass, { label: string; className: string }> = {
  express: { label: "Express", className: "border-red-500 text-red-600 dark:text-red-400" },
  priority: { label: "Priority", className: "border-orange-500 text-orange-600 dark:text-orange-400" },
  standard: { label: "Standard", className: "border-zinc-400 text-zinc-500 dark:text-zinc-400" },
  economy: { label: "Economy", className: "border-zinc-300 text-zinc-400 dark:border-zinc-600 dark:text-zinc-500" },
};

function formatHours(hours?: number) {
  if (hours === undefined || hours === 0) return "0h";
  const minutes = Math.round(hours * 60);
  const wholeHours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (wholeHours === 0) return `${rest}m`;
  return rest === 0 ? `${wholeHours}h` : `${wholeHours}h ${rest}m`;
}

interface PackageCardProps {
  workPackage: WorkPackage;
  onOpen: (workPackage: WorkPackage) => void;
}

/** One ticket as a parcel: type tape, barcode label, handling stamp, handler, ship-by date and packing progress. */
export function PackageCard({ workPackage, onOpen }: Readonly<PackageCardProps>) {
  const typeColor = getTypeColor(workPackage.type);
  const priority = workPackage.priorityLabel ?? workPackage.priority;
  const handling = getHandlingClass(priority);
  const stamp = HANDLING_STAMP[handling];
  const urgency = getReleaseDevUrgency(workPackage);
  const shipBy = workPackage.customField25 ?? workPackage.dueDate;
  const progress = Math.min(100, Math.max(0, workPackage.percentDone));
  // Lateness is judged on the Release Dev date, like the table's red rows.
  const days = urgency ? daysUntilShipBy(workPackage.customField25) : null;
  const alarmText = days === null ? null : describeShipBy(days);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onOpen(workPackage);
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(workPackage)}
      onKeyDown={handleKeyDown}
      data-flip-id={`package-${workPackage.id}`}
      aria-label={`Open ticket #${workPackage.id}: ${workPackage.subject}, ${workPackage.type}, ${priority} priority${getReleaseDevUrgencyLabel(urgency)}`}
      className={cn(
        "package-card group relative cursor-pointer overflow-hidden rounded-md border border-amber-900/15 bg-[#fbf6ee] text-left dark:border-amber-200/10 dark:bg-[#231f1b] shadow-sm outline-none transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring",
        `package-card--${handling}`,
        urgency && `package-card--${urgency}`,
        urgency === "overdue" && "border-2 border-red-500 bg-red-50 dark:border-red-500 dark:bg-red-950/40",
        urgency === "soon" && "border-2 border-amber-400 bg-amber-50 dark:border-amber-500 dark:bg-amber-950/30",
      )}
    >
      {/* Packing tape across the lid, in the ticket type's colour. */}
      <span
        aria-hidden
        className="package-card__tape absolute inset-y-0 left-1/2 w-5 -translate-x-1/2 opacity-15"
        style={{ backgroundColor: typeColor }}
      />
      {urgency ? (
        /* Late parcels get a warning band across the lid instead of the plain tape edge. */
        <div
          className={cn(
            "package-card__alarm relative flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white",
            urgency === "overdue" ? "package-card__alarm--overdue bg-red-600" : "package-card__alarm--soon bg-amber-500",
          )}
        >
          <span aria-hidden className="package-card__alarm-hazard absolute inset-y-0 right-0 w-16" />
          <SirenIcon aria-hidden className="package-card__alarm-icon relative size-3.5" />
          <span className="package-card__alarm-text relative">
            {urgency === "overdue" ? "Late shipment" : "Ship soon"}
            {alarmText && ` · ${alarmText}`}
          </span>
        </div>
      ) : (
        <span aria-hidden className="package-card__tape-edge absolute inset-x-0 top-0 h-1" style={{ backgroundColor: typeColor }} />
      )}
      {/* Lid seam where the two box flaps meet. */}
      <span aria-hidden className="package-card__seam absolute inset-x-3 top-2 hidden border-t border-dashed border-amber-900/20 dark:border-amber-100/10" />

      <div className="package-card__body relative flex flex-col gap-2 p-2.5 pt-3">
        <div className="package-card__label-row flex items-start justify-between gap-2">
          <div className="package-card__label flex flex-col gap-0.5 rounded-sm border border-dashed bg-background/80 px-1.5 py-1">
            <span aria-hidden className="package-card__barcode flex h-4 items-stretch gap-px">
              {barcodeBars(workPackage.id).map((width, bar) => (
                <span key={bar} className="package-card__barcode-bar bg-foreground/80" style={{ width }} />
              ))}
            </span>
            <span className="package-card__id font-number text-[10px] leading-none tracking-wider">#{workPackage.id}</span>
          </div>
          <span
            className={cn(
              "package-card__stamp -rotate-6 rounded-sm border-2 px-1 py-px text-[9px] font-extrabold uppercase tracking-widest",
              stamp.className,
            )}
            title={`${priority} priority`}
          >
            {stamp.label}
          </span>
        </div>

        <p className="package-card__subject line-clamp-2 text-xs font-medium leading-snug" title={workPackage.subject}>
          {workPackage.subject}
        </p>

        <div className="package-card__meta flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
          <span className="package-card__type flex items-center gap-1">
            <span aria-hidden className="package-card__type-dot size-2 rounded-sm" style={{ backgroundColor: typeColor }} />
            {workPackage.type}
          </span>
          <span className="package-card__handler flex min-w-0 items-center gap-1" title="Handler (assignee)">
            <UserIcon aria-hidden className="package-card__handler-icon size-3 shrink-0" />
            <span className="package-card__handler-name truncate">{workPackage.assignee || "Unassigned"}</span>
          </span>
        </div>

        <div className="package-card__footer flex items-center justify-between gap-2 text-[11px]">
          <span
            className={cn(
              "package-card__ship-by flex items-center gap-1 text-muted-foreground",
              urgency === "overdue" && "package-card__ship-by--overdue font-semibold text-red-600 dark:text-red-400",
              urgency === "soon" && "package-card__ship-by--soon font-semibold text-amber-600 dark:text-amber-400",
            )}
            title={workPackage.customField25 ? "Ship by (Release Dev date)" : "Ship by (due date)"}
          >
            <TruckIcon aria-hidden className="package-card__ship-by-icon size-3" />
            {shipBy ? formatDateDDMMYYYY(shipBy) : "No date"}
            {urgency === "overdue" && alarmText && (
              <span className="package-card__ship-by-late rounded-sm bg-red-600 px-1 text-[9px] font-bold uppercase text-white">
                {alarmText}
              </span>
            )}
          </span>
          <span className="package-card__logged flex items-center gap-1 text-muted-foreground" title="Logged time">
            <ClockIcon aria-hidden className="package-card__logged-icon size-3" />
            {formatHours(workPackage.spentHours)}
          </span>
        </div>

        <div className="package-card__progress flex items-center gap-2" title={`Packed ${progress}%`}>
          <span className="package-card__progress-track h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className="package-card__progress-bar progress-shimmer block h-full rounded-full"
              style={{ width: `${progress}%`, backgroundColor: typeColor }}
            />
          </span>
          <span className="package-card__progress-value w-8 text-right text-[10px] tabular-nums font-number text-muted-foreground">
            {progress}%
          </span>
        </div>
      </div>
    </div>
  );
}
