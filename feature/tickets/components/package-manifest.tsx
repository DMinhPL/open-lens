"use client";

import { useRef } from "react";
import { ClipboardListIcon, ClockIcon, TruckIcon, UserIcon } from "lucide-react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { Button } from "@/components/ui/button";
import { getTypeColor } from "@/core/colors/type-colors";
import type { StatusGroup } from "@/core/domain/status-groups";
import type { WorkPackage } from "@/core/domain/types";
import { getReleaseDevUrgency } from "@/core/domain/work-package-filters";
import { gsap, MOTION_OK, useGSAP } from "@/core/motion/gsap";
import { cn, formatDateDDMMYYYY } from "@/core/utils";
import { barcodeBars, getHandlingClass, WAREHOUSE_ZONES, type WarehouseZone } from "@/feature/tickets/warehouse-zones";

function formatHours(hours?: number) {
  if (!hours) return "0h";
  const minutes = Math.round(hours * 60);
  const wholeHours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (wholeHours === 0) return `${rest}m`;
  return rest === 0 ? `${wholeHours}h` : `${wholeHours}h ${rest}m`;
}

interface PackageManifestProps {
  workPackage: WorkPackage | null;
  zone: WarehouseZone | null;
  counts: Map<StatusGroup, number>;
  lateCount: number;
  total: number;
  onOpen: (workPackage: WorkPackage) => void;
}

/** Side panel: the shipping label of the inspected package, or a stock report when none is inspected. */
export function PackageManifest({ workPackage, zone, counts, lateCount, total, onOpen }: Readonly<PackageManifestProps>) {
  const scope = useRef<HTMLDivElement>(null);

  // Each new label slides in like a fresh sheet off the printer.
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.from(".package-manifest__sheet", { y: -14, opacity: 0, duration: 0.35, ease: "power2.out", clearProps: "transform,opacity" });
      });
      return () => media.revert();
    },
    { scope, dependencies: [workPackage?.id ?? null], revertOnUpdate: true },
  );

  return (
    <aside ref={scope} className="package-manifest flex flex-col gap-3 rounded-xl border bg-card/80 p-3 backdrop-blur" aria-live="polite">
      <h3 className="package-manifest__heading flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <ClipboardListIcon aria-hidden className="package-manifest__heading-icon size-3.5" />
        {workPackage ? "Shipping label" : "Stock report"}
      </h3>
      {workPackage ? <ShippingLabel workPackage={workPackage} zone={zone} onOpen={onOpen} /> : <StockReport counts={counts} lateCount={lateCount} total={total} />}
    </aside>
  );
}

function ShippingLabel({ workPackage, zone, onOpen }: Readonly<{ workPackage: WorkPackage; zone: WarehouseZone | null; onOpen: (workPackage: WorkPackage) => void }>) {
  const typeColor = getTypeColor(workPackage.type);
  const priority = workPackage.priorityLabel ?? workPackage.priority;
  const handling = getHandlingClass(priority);
  const urgency = getReleaseDevUrgency(workPackage);
  const shipBy = workPackage.customField25 ?? workPackage.dueDate;
  const progress = Math.min(100, Math.max(0, workPackage.percentDone));

  return (
    <div className="package-manifest__sheet flex flex-col gap-3 rounded-md border border-dashed bg-background p-3 font-mono">
      <div className="package-manifest__label-top flex items-start justify-between gap-2">
        <div className="package-manifest__barcode-block flex flex-col gap-1">
          <span aria-hidden className="package-manifest__barcode flex h-8 items-stretch gap-px">
            {barcodeBars(workPackage.id).map((width, bar) => (
              <span key={bar} className="package-manifest__barcode-bar bg-foreground" style={{ width: width + 0.5 }} />
            ))}
          </span>
          <span className="package-manifest__id text-sm font-bold tracking-widest">#{workPackage.id}</span>
        </div>
        <span
          className={cn(
            "package-manifest__stamp -rotate-6 rounded-sm border-2 px-1.5 py-0.5 font-sans text-[10px] font-extrabold uppercase tracking-widest",
            handling === "express" && "package-manifest__stamp--express border-red-500 text-red-600 dark:text-red-400",
            handling === "priority" && "package-manifest__stamp--priority border-orange-500 text-orange-600 dark:text-orange-400",
            (handling === "standard" || handling === "economy") && "border-zinc-400 text-zinc-500",
          )}
        >
          {handling}
        </span>
      </div>

      <p className="package-manifest__subject font-sans text-sm font-medium leading-snug">{workPackage.subject}</p>

      <dl className="package-manifest__fields grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
        <div className="package-manifest__field package-manifest__field--type">
          <dt className="package-manifest__field-label text-muted-foreground">Contents</dt>
          <dd className="package-manifest__field-value flex items-center gap-1.5">
            <span aria-hidden className="package-manifest__type-dot size-2 rounded-sm" style={{ backgroundColor: typeColor }} />
            {workPackage.type}
          </dd>
        </div>
        <div className="package-manifest__field package-manifest__field--zone">
          <dt className="package-manifest__field-label text-muted-foreground">Location</dt>
          <dd className="package-manifest__field-value">
            {zone ? `${zone.code} · ${zone.name}` : "—"}
          </dd>
        </div>
        <div className="package-manifest__field package-manifest__field--status">
          <dt className="package-manifest__field-label text-muted-foreground">Status</dt>
          <dd className="package-manifest__field-value">{workPackage.statusLabel ?? workPackage.status}</dd>
        </div>
        <div className="package-manifest__field package-manifest__field--priority">
          <dt className="package-manifest__field-label text-muted-foreground">Priority</dt>
          <dd className="package-manifest__field-value">{priority}</dd>
        </div>
        <div className="package-manifest__field package-manifest__field--handler col-span-2">
          <dt className="package-manifest__field-label text-muted-foreground">Handler</dt>
          <dd className="package-manifest__field-value flex items-center gap-1.5">
            <UserIcon aria-hidden className="package-manifest__field-icon size-3" />
            {workPackage.assignee || "Unassigned"}
          </dd>
        </div>
        <div className="package-manifest__field package-manifest__field--ship-by">
          <dt className="package-manifest__field-label text-muted-foreground">Ship by</dt>
          <dd
            className={cn(
              "package-manifest__field-value flex items-center gap-1.5",
              urgency === "overdue" && "package-manifest__field-value--overdue font-bold text-red-600 dark:text-red-400",
              urgency === "soon" && "package-manifest__field-value--soon font-bold text-amber-600 dark:text-amber-400",
            )}
          >
            <TruckIcon aria-hidden className="package-manifest__field-icon size-3" />
            {shipBy ? formatDateDDMMYYYY(shipBy) : "No date"}
          </dd>
        </div>
        <div className="package-manifest__field package-manifest__field--logged">
          <dt className="package-manifest__field-label text-muted-foreground">Logged</dt>
          <dd className="package-manifest__field-value flex items-center gap-1.5">
            <ClockIcon aria-hidden className="package-manifest__field-icon size-3" />
            {formatHours(workPackage.spentHours)}
          </dd>
        </div>
      </dl>

      <div className="package-manifest__progress flex items-center gap-2 text-[11px]">
        <span className="package-manifest__progress-label text-muted-foreground">Packed</span>
        <span className="package-manifest__progress-track h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <span className="package-manifest__progress-bar progress-shimmer block h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: typeColor }} />
        </span>
        <span className="package-manifest__progress-value tabular-nums font-number">{progress}%</span>
      </div>

      <Button size="sm" className="package-manifest__open font-sans" onClick={() => onOpen(workPackage)}>
        Open package
      </Button>
    </div>
  );
}

function StockReport({ counts, lateCount, total }: Readonly<{ counts: Map<StatusGroup, number>; lateCount: number; total: number }>) {
  return (
    <div className="package-manifest__sheet package-manifest__report flex flex-col gap-3">
      <div className="package-manifest__totals grid grid-cols-2 gap-2">
        <div className="package-manifest__total rounded-md border bg-background/70 px-2.5 py-2">
          <span className="package-manifest__total-label block text-[11px] text-muted-foreground">In stock</span>
          <AnimatedNumber value={total} className="package-manifest__total-value text-2xl font-bold" />
        </div>
        <div className="package-manifest__total package-manifest__total--late rounded-md border bg-background/70 px-2.5 py-2">
          <span className="package-manifest__total-label block text-[11px] text-muted-foreground">Late</span>
          <AnimatedNumber value={lateCount} className="package-manifest__total-value text-2xl font-bold text-red-600 dark:text-red-400" />
        </div>
      </div>
      <ul className="package-manifest__zones flex flex-col gap-1.5">
        {WAREHOUSE_ZONES.map((zone) => {
          const count = counts.get(zone.group) ?? 0;
          return (
            <li key={zone.group} className={`package-manifest__zone package-manifest__zone--${zone.group} flex flex-col gap-1`}>
              <span className="package-manifest__zone-row flex items-center gap-2 text-xs">
                <span className="package-manifest__zone-code font-mono text-[10px] font-bold" style={{ color: zone.color }}>
                  {zone.code}
                </span>
                <span className="package-manifest__zone-name flex-1 truncate">{zone.name}</span>
                <span className="package-manifest__zone-count tabular-nums font-number font-semibold">{count}</span>
              </span>
              <span className="package-manifest__zone-track h-1 overflow-hidden rounded-full bg-muted">
                <span
                  className="package-manifest__zone-fill progress-shimmer block h-full rounded-full transition-[width] duration-700"
                  style={{ width: `${total ? (count / total) * 100 : 0}%`, backgroundColor: zone.color }}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="package-manifest__hint text-[11px] text-muted-foreground">Point at a box to read its label. Click it to open the ticket.</p>
    </div>
  );
}
