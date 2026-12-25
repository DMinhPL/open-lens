"use client";

import { memo, useCallback, useMemo, useRef, useState } from "react";
import { ArrowLeftIcon, FlashlightIcon, ForkliftIcon, Maximize2Icon, SirenIcon, WarehouseIcon } from "lucide-react";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { FlipContainer } from "@/components/motion/flip-container";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getTypeColor } from "@/core/colors/type-colors";
import type { StatusGroup } from "@/core/domain/status-groups";
import type { OpenProjectStatus, WorkPackage } from "@/core/domain/types";
import { getReleaseDevUrgency } from "@/core/domain/work-package-filters";
import { gsap, MOTION_OK, useGSAP } from "@/core/motion/gsap";
import { cn } from "@/core/utils";
import { DeveloperDesk } from "@/feature/tickets/components/developer-desk";
import { PackageBox, type BoxDensity } from "@/feature/tickets/components/package-box";
import { PackageCard } from "@/feature/tickets/components/package-card";
import { PackageManifest } from "@/feature/tickets/components/package-manifest";
import { WAREHOUSE_ZONES, groupIntoZones, type WarehouseZone } from "@/feature/tickets/warehouse-zones";

/** Boxes per pallet: a 3×3 stack. */
const PALLET_SIZE = 9;

/** Where each zone sits on the floor plan (CSS grid areas, see .warehouse-floor__plan in globals.css). */
const ZONE_AREA: Record<StatusGroup, string> = {
  open: "inbound",
  pending: "holding",
  inProgress: "packing",
  review: "qc",
  done: "shipped",
  cancelled: "returns",
};

const ROUTE_ZONES = WAREHOUSE_ZONES.filter((zone) => zone.onRoute);

interface WarehouseFloorProps {
  workPackages: WorkPackage[];
  statuses: OpenProjectStatus[] | null | undefined;
  density: BoxDensity;
  onDensityChange: (density: BoxDensity) => void;
  onOpen: (workPackage: WorkPackage) => void;
}

function chunk<T>(items: T[], size: number): T[][] {
  const pallets: T[][] = [];
  for (let start = 0; start < items.length; start += size) pallets.push(items.slice(start, start + size));
  return pallets;
}

/**
 * The forklift aisle along the top of the floor. Its stops share the plan's columns, so each stop
 * sits right above its zone; GSAP drives the forklift from stop to stop and lifts at each one.
 */
function ForkliftLane({ counts }: Readonly<{ counts: Map<StatusGroup, number> }>) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const lane = scope.current;
      if (!lane) return;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        const forklift = lane.querySelector<HTMLElement>(".warehouse-floor__forklift");
        const cargo = lane.querySelector<HTMLElement>(".warehouse-floor__forklift-cargo");
        const stops = gsap.utils.toArray<HTMLElement>(".warehouse-floor__stop", lane);
        if (!forklift || !cargo || stops.length === 0) return;

        // Stop centres are measured when the timeline is (re)built, so a resize rebuilds it.
        const centre = (stop: HTMLElement) => stop.offsetLeft + stop.offsetWidth / 2 - forklift.offsetWidth / 2;
        const route = gsap.timeline({ repeat: -1, repeatDelay: 0.4 });
        route.set(forklift, { x: centre(stops[0]) - 60, opacity: 0 }).to(forklift, { opacity: 1, duration: 0.3 });
        stops.forEach((stop, index) => {
          route
            .to(forklift, { x: centre(stop), duration: index === 0 ? 0.8 : 1.6, ease: "power1.inOut" })
            .to(cargo, { backgroundColor: ROUTE_ZONES[index]?.color ?? "#71717a", duration: 0.2 })
            .to(cargo, { y: -5, duration: 0.25, ease: "power2.out" })
            .to(cargo, { y: 0, duration: 0.3, ease: "bounce.out" })
            .to(stop, { scale: 1.08, duration: 0.15, yoyo: true, repeat: 1 }, "<");
        });
        route.to(forklift, { x: "+=60", opacity: 0, duration: 0.7, ease: "power1.in" });

        gsap.to(".warehouse-floor__lane-marking", { backgroundPositionX: "+=40px", duration: 1.6, ease: "none", repeat: -1 });
      });
      return () => media.revert();
    },
    { scope },
  );

  return (
    <div
      ref={scope}
      aria-hidden
      className="warehouse-floor__lane relative hidden h-12 items-center rounded-lg bg-zinc-800/90 px-0 lg:grid dark:bg-zinc-900"
    >
      <span className="warehouse-floor__lane-marking absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2" />
      <div className="warehouse-floor__stops warehouse-floor__columns relative grid h-full items-center gap-3">
        {ROUTE_ZONES.map((zone) => (
          <span
            key={zone.group}
            className={`warehouse-floor__stop warehouse-floor__stop--${zone.group} mx-auto flex items-center gap-1.5 rounded-full border bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-200`}
            style={{ gridArea: ZONE_AREA[zone.group], borderColor: zone.color }}
          >
            <span className="warehouse-floor__stop-code font-mono" style={{ color: zone.color }}>
              {zone.code}
            </span>
            {counts.get(zone.group) ?? 0}
          </span>
        ))}
      </div>
      <span className="warehouse-floor__forklift absolute left-0 top-1/2 flex -translate-y-1/2 items-end text-amber-400">
        <ForkliftIcon className="warehouse-floor__forklift-icon size-7" />
        <span className="warehouse-floor__forklift-cargo mb-3 -ml-1 size-3 rounded-[2px] bg-sky-500 shadow" />
      </span>
    </div>
  );
}

interface ZonePlotProps {
  zone: WarehouseZone;
  packages: WorkPackage[];
  density: BoxDensity;
  activeId: number | null;
  onOpen: (workPackage: WorkPackage) => void;
  onInspect: (id: number | null) => void;
  onEnterAisle: (zone: WarehouseZone) => void;
}

/** One painted zone on the floor: stencil code, header, and its stock stacked on pallets. */
const ZonePlot = memo(function ZonePlot({ zone, packages, density, activeId, onOpen, onInspect, onEnterAisle }: Readonly<ZonePlotProps>) {
  const late = packages.filter((workPackage) => getReleaseDevUrgency(workPackage) === "overdue").length;
  const dock = zone.group === "open" ? "inbound" : zone.group === "done" ? "outbound" : null;

  return (
    <section
      aria-label={`${zone.name}: ${packages.length} tickets`}
      className={`warehouse-zone warehouse-zone--${zone.group} relative flex min-h-40 flex-col overflow-hidden rounded-xl border-2 border-dashed bg-card/60 backdrop-blur-sm`}
      style={{ gridArea: ZONE_AREA[zone.group], borderColor: `${zone.color}99` }}
    >
      {/* Code painted on the floor. */}
      <span
        aria-hidden
        className="warehouse-zone__stencil pointer-events-none absolute -bottom-4 right-2 select-none font-mono text-7xl font-black opacity-[0.07]"
        style={{ color: zone.color }}
      >
        {zone.code}
      </span>
      {dock && (
        <span
          aria-hidden
          className={cn(
            "warehouse-zone__dock-doors absolute inset-y-3 w-2 rounded-sm",
            dock === "inbound" ? "warehouse-zone__dock-doors--inbound -left-px" : "warehouse-zone__dock-doors--outbound -right-px",
          )}
        />
      )}

      <header className="warehouse-zone__header relative flex items-center gap-2 px-3 pt-2.5">
        <span
          className="warehouse-zone__code grid size-7 shrink-0 place-items-center rounded font-mono text-[11px] font-bold text-white"
          style={{ backgroundColor: zone.color }}
        >
          {zone.code}
        </span>
        <div className="warehouse-zone__title flex min-w-0 flex-col">
          <h3 className="warehouse-zone__name truncate text-sm font-semibold leading-tight">{zone.name}</h3>
          <p className="warehouse-zone__hint truncate text-[11px] text-muted-foreground" title={zone.hint}>
            {zone.hint}
          </p>
        </div>
        {/* shrink-0: the title truncates first; the stock readout must never squeeze or wrap. */}
        <div className="warehouse-zone__stock ml-auto flex shrink-0 items-center gap-2">
          {late > 0 && (
            <span
              title={`${late} late shipment${late === 1 ? "" : "s"}`}
              className="warehouse-zone__late flex h-5 items-center gap-0.5 whitespace-nowrap rounded-full bg-red-600 pl-1.5 pr-2 text-[11px] font-bold tabular-nums font-number text-white shadow-[0_0_10px_rgb(220_38_38/0.6)] motion-safe:animate-pulse"
            >
              <SirenIcon aria-hidden className="warehouse-zone__late-icon size-3" />
              <span aria-hidden className="warehouse-zone__late-count">
                {late}
              </span>
              <span className="warehouse-zone__late-label sr-only">
                {late} late shipment{late === 1 ? "" : "s"}
              </span>
            </span>
          )}
          <AnimatedNumber value={packages.length} className="warehouse-zone__count text-xl font-bold leading-none" />
          <Button
            variant="ghost"
            size="icon-sm"
            className="warehouse-zone__enter"
            aria-label={`Walk into ${zone.name}`}
            disabled={packages.length === 0}
            onClick={() => onEnterAisle(zone)}
          >
            <Maximize2Icon />
          </Button>
        </div>
      </header>

      <div
        className={cn(
          "warehouse-zone__stock-area relative flex-1 overflow-y-auto p-3 scrollbar-thin",
          density === "labelled"
            ? "warehouse-zone__stock-area--labelled grid max-h-[30rem] grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] content-start gap-2"
            : "warehouse-zone__stock-area--compact flex max-h-[26rem] flex-wrap content-start gap-3",
        )}
      >
        {packages.length === 0 ? (
          <p className="warehouse-zone__empty col-span-full m-auto text-xs text-muted-foreground">Floor clear</p>
        ) : density === "labelled" ? (
          packages.map((workPackage) => (
            <PackageBox
              key={workPackage.id}
              workPackage={workPackage}
              density="labelled"
              active={workPackage.id === activeId}
              onOpen={onOpen}
              onInspect={onInspect}
            />
          ))
        ) : (
          chunk(packages, PALLET_SIZE).map((pallet, palletIndex) => (
            <div key={palletIndex} className="warehouse-pallet flex flex-col items-center gap-0.5">
              <div className="warehouse-pallet__stack grid grid-cols-3 gap-[3px]">
                {pallet.map((workPackage) => (
                  <PackageBox
                    key={workPackage.id}
                    workPackage={workPackage}
                    density="compact"
                    active={workPackage.id === activeId}
                    onOpen={onOpen}
                    onInspect={onInspect}
                  />
                ))}
              </div>
              <span aria-hidden className="warehouse-pallet__base h-1.5 w-[72px] rounded-[1px]" />
            </div>
          ))
        )}
      </div>

      {/* The Packing floor is where tickets are worked on: a developer is at the bench. */}
      {zone.group === "inProgress" && (
        <div className="warehouse-zone__workstation pointer-events-none flex shrink-0 justify-end px-3 pb-2">
          <DeveloperDesk workInProgress={packages.length} className="warehouse-zone__developer h-auto w-full max-w-[20rem]" />
        </div>
      )}
    </section>
  );
});

/** Inside one zone: its packages as full cards, for reading subjects and dates. */
function AisleView({
  zone,
  packages,
  onOpen,
  onBack,
}: Readonly<{ zone: WarehouseZone; packages: WorkPackage[]; onOpen: (workPackage: WorkPackage) => void; onBack: () => void }>) {
  const scope = useRef<HTMLDivElement>(null);
  // Late parcels go to the front of the shelf: overdue first, then due soon, then the rest in their usual order.
  const urgencyRank = (workPackage: WorkPackage) => {
    const urgency = getReleaseDevUrgency(workPackage);
    return urgency === "overdue" ? 0 : urgency === "soon" ? 1 : 2;
  };
  const shelf = [...packages].sort((a, b) => urgencyRank(a) - urgencyRank(b));
  const overdueCount = shelf.filter((workPackage) => urgencyRank(workPackage) === 0).length;
  const soonCount = shelf.filter((workPackage) => urgencyRank(workPackage) === 1).length;

  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.from(".warehouse-aisle__header", { x: -24, opacity: 0, duration: 0.4, ease: "power2.out", clearProps: "transform,opacity" });
        gsap.from(".package-card", { y: 24, opacity: 0, duration: 0.45, stagger: 0.02, ease: "back.out(1.5)", clearProps: "transform,opacity" });
        // Overdue cards give a short shake every few seconds, like the boxes on the floor.
        gsap.to(".package-card--overdue", {
          keyframes: { rotation: [0, -2.5, 2, -1.5, 1, 0] },
          duration: 0.6,
          ease: "power1.inOut",
          stagger: { each: 0.1, repeat: -1, repeatDelay: 3.6 },
          delay: 1.2,
        });
      });
      return () => media.revert();
    },
    { scope },
  );

  return (
    <div ref={scope} className={`warehouse-aisle warehouse-aisle--${zone.group} flex flex-col gap-3`}>
      <header
        className="warehouse-aisle__header flex items-center gap-3 rounded-xl border-2 bg-card/80 px-3 py-2 backdrop-blur"
        style={{ borderColor: zone.color }}
      >
        <Button variant="outline" size="sm" className="warehouse-aisle__back" onClick={onBack}>
          <ArrowLeftIcon />
          Floor plan
        </Button>
        <span
          className="warehouse-aisle__code grid size-8 place-items-center rounded font-mono text-xs font-bold text-white"
          style={{ backgroundColor: zone.color }}
        >
          {zone.code}
        </span>
        <div className="warehouse-aisle__title flex min-w-0 flex-col">
          <h3 className="warehouse-aisle__name text-sm font-semibold">{zone.name}</h3>
          <p className="warehouse-aisle__hint truncate text-[11px] text-muted-foreground">{zone.hint}</p>
        </div>
        {overdueCount > 0 && (
          <span className="warehouse-aisle__late ml-auto flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white shadow-[0_0_10px_rgb(220_38_38/0.6)] motion-safe:animate-pulse">
            <SirenIcon aria-hidden className="warehouse-aisle__late-icon size-3.5" />
            {overdueCount} late
          </span>
        )}
        {soonCount > 0 && (
          <span
            className={cn(
              "warehouse-aisle__soon rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white",
              overdueCount === 0 && "ml-auto",
            )}
          >
            {soonCount} due soon
          </span>
        )}
        <span className={cn("warehouse-aisle__count text-sm text-muted-foreground", overdueCount === 0 && soonCount === 0 && "ml-auto")}>
          <span className="warehouse-aisle__count-value font-bold text-foreground">{packages.length}</span> packages
        </span>
      </header>
      <div className="warehouse-aisle__shelf grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
        {shelf.map((workPackage) => (
          <PackageCard key={workPackage.id} workPackage={workPackage} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

/**
 * Alarm bar over the floor: how many shipments are late or close to their ship-by date, the late
 * ones as #ID chips (point to read the label, click to open), and a Spotlight that dims on-time stock.
 */
function LateShipmentsBar({
  overdue,
  soonCount,
  spotlight,
  onSpotlightChange,
  onOpen,
  onInspect,
}: Readonly<{
  overdue: WorkPackage[];
  soonCount: number;
  spotlight: boolean;
  onSpotlightChange: (on: boolean) => void;
  onOpen: (workPackage: WorkPackage) => void;
  onInspect: (id: number | null) => void;
}>) {
  const shown = overdue.slice(0, 10);
  return (
    <div
      role="status"
      className={cn(
        "warehouse-alarm relative flex flex-wrap items-center gap-2 overflow-hidden rounded-lg border px-3 py-2",
        overdue.length > 0
          ? "warehouse-alarm--overdue border-red-500/60 bg-red-500/10"
          : "warehouse-alarm--soon border-amber-500/60 bg-amber-500/10",
      )}
    >
      <span aria-hidden className="warehouse-alarm__stripe absolute inset-y-0 left-0 w-1.5" />
      <SirenIcon
        aria-hidden
        className={cn(
          "warehouse-alarm__icon ml-1 size-5 shrink-0",
          overdue.length > 0 ? "warehouse-alarm__icon--overdue text-red-600 dark:text-red-400" : "warehouse-alarm__icon--soon text-amber-600 dark:text-amber-400",
        )}
      />
      <p className="warehouse-alarm__summary text-sm">
        {overdue.length > 0 && (
          <span className="warehouse-alarm__overdue font-bold text-red-600 dark:text-red-400">
            {overdue.length} late shipment{overdue.length === 1 ? "" : "s"}
          </span>
        )}
        {overdue.length > 0 && soonCount > 0 && <span className="warehouse-alarm__separator text-muted-foreground"> · </span>}
        {soonCount > 0 && (
          <span className="warehouse-alarm__soon font-semibold text-amber-600 dark:text-amber-400">{soonCount} due soon</span>
        )}
      </p>
      <div className="warehouse-alarm__chips flex flex-wrap items-center gap-1">
        {shown.map((workPackage) => (
          <button
            key={workPackage.id}
            type="button"
            className="warehouse-alarm__chip rounded bg-red-600 px-1.5 py-0.5 font-number text-[10px] font-bold text-white transition-[scale] hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={workPackage.subject}
            onMouseEnter={() => onInspect(workPackage.id)}
            onFocus={() => onInspect(workPackage.id)}
            onClick={() => onOpen(workPackage)}
          >
            #{workPackage.id}
          </button>
        ))}
        {overdue.length > shown.length && (
          <span className="warehouse-alarm__more text-[11px] text-muted-foreground">+{overdue.length - shown.length} more</span>
        )}
      </div>
      <Button
        variant={spotlight ? "default" : "outline"}
        size="sm"
        aria-pressed={spotlight}
        className="warehouse-alarm__spotlight ml-auto"
        onClick={() => onSpotlightChange(!spotlight)}
      >
        <FlashlightIcon aria-hidden />
        {spotlight ? "Show all stock" : "Spotlight late"}
      </Button>
    </div>
  );
}

/**
 * Tickets as a warehouse floor plan seen from above: painted zones laid out along the route from
 * inbound dock to outbound dock, each ticket a box stacked on pallets, a forklift running the aisle,
 * and a manifest panel that reads the label of the box under the pointer.
 */
export function WarehouseFloor({ workPackages, statuses, density, onDensityChange, onOpen }: Readonly<WarehouseFloorProps>) {
  const scope = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [aisle, setAisle] = useState<StatusGroup | null>(null);
  const [spotlight, setSpotlight] = useState(false);
  const zones = useMemo(() => groupIntoZones(workPackages, statuses), [workPackages, statuses]);
  const counts = useMemo(() => new Map(WAREHOUSE_ZONES.map((zone) => [zone.group, zones.get(zone.group)?.length ?? 0])), [zones]);
  const overdue = useMemo(() => workPackages.filter((workPackage) => getReleaseDevUrgency(workPackage) === "overdue"), [workPackages]);
  const soonCount = useMemo(() => workPackages.filter((workPackage) => getReleaseDevUrgency(workPackage) === "soon").length, [workPackages]);
  const lateCount = overdue.length;
  const types = useMemo(() => Array.from(new Set(workPackages.map((workPackage) => workPackage.type))).sort(), [workPackages]);
  const flipKey = useMemo(
    () => workPackages.map((workPackage) => `${workPackage.id}:${workPackage.statusLabel ?? workPackage.status}`).join(","),
    [workPackages],
  );

  const activePackage = workPackages.find((workPackage) => workPackage.id === activeId) ?? null;
  const activeZone = activePackage
    ? WAREHOUSE_ZONES.find((zone) => zones.get(zone.group)?.includes(activePackage)) ?? null
    : null;
  const aisleZone = aisle ? WAREHOUSE_ZONES.find((zone) => zone.group === aisle) ?? null : null;

  const inspect = useCallback((id: number | null) => setActiveId(id), []);
  const enterAisle = useCallback((zone: WarehouseZone) => setAisle(zone.group), []);

  // Floor plan entrance: zones are painted onto the floor, then pallets are stacked.
  useGSAP(
    () => {
      if (aisle) return;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.from(".warehouse-zone", { scale: 0.94, opacity: 0, duration: 0.5, stagger: 0.07, ease: "power2.out", clearProps: "transform,opacity" });
        gsap.from(density === "labelled" ? ".warehouse-box--labelled" : ".warehouse-pallet", {
          y: -18,
          opacity: 0,
          duration: 0.45,
          stagger: { amount: 0.9 },
          delay: 0.25,
          ease: "back.out(1.8)",
          clearProps: "transform,opacity",
        });
      });
      return () => media.revert();
    },
    { scope, dependencies: [aisle, density], revertOnUpdate: true },
  );

  // Overdue boxes give a short shake every few seconds, staggered, so they catch the eye.
  useGSAP(
    () => {
      if (aisle || lateCount === 0) return;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        gsap.to(".warehouse-box--overdue", {
          keyframes: { rotation: [0, -12, 10, -8, 6, 0] },
          duration: 0.6,
          ease: "power1.inOut",
          stagger: { each: 0.08, repeat: -1, repeatDelay: 3.4 },
          delay: 1.5,
        });
      });
      return () => media.revert();
    },
    { scope, dependencies: [aisle, density, flipKey, lateCount], revertOnUpdate: true },
  );

  if (workPackages.length === 0) {
    return (
      <div className="warehouse-floor warehouse-floor--empty flex flex-col items-center gap-2 rounded-xl border py-16 text-center text-sm text-muted-foreground">
        <WarehouseIcon aria-hidden className="warehouse-floor__empty-icon size-8 opacity-50" />
        No packages match the current filters.
      </div>
    );
  }

  return (
    <div ref={scope} className="warehouse-floor grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="warehouse-floor__main flex min-w-0 flex-col gap-3">
        {aisleZone ? (
          <AisleView zone={aisleZone} packages={zones.get(aisleZone.group) ?? []} onOpen={onOpen} onBack={() => setAisle(null)} />
        ) : (
          <>
            <div className="warehouse-floor__toolbar flex items-center justify-between gap-2">
              <p className="warehouse-floor__toolbar-hint text-[11px] text-muted-foreground">
                {density === "labelled" ? "Each parcel shows its #ID, subject and handler." : "One box per ticket, 9 to a pallet. Point at a box to read its label."}
              </p>
              <Tabs
                className="warehouse-floor__density-tabs"
                value={density}
                onValueChange={(value) => onDensityChange(value as BoxDensity)}
              >
                <TabsList className="warehouse-floor__density-list" aria-label="Box size">
                  <TabsTrigger className="warehouse-floor__density-tab warehouse-floor__density-tab--compact" value="compact">
                    Boxes
                  </TabsTrigger>
                  <TabsTrigger className="warehouse-floor__density-tab warehouse-floor__density-tab--labelled" value="labelled">
                    Labelled
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            {(lateCount > 0 || soonCount > 0) && (
              <LateShipmentsBar
                overdue={overdue}
                soonCount={soonCount}
                spotlight={spotlight}
                onSpotlightChange={setSpotlight}
                onOpen={onOpen}
                onInspect={inspect}
              />
            )}
            <ForkliftLane counts={counts} />
            <FlipContainer
              flipKey={flipKey}
              targets=".warehouse-box"
              className={cn(
                "warehouse-floor__plan warehouse-floor__columns grid gap-3",
                spotlight && "warehouse-floor__plan--spotlight",
              )}
            >
              {WAREHOUSE_ZONES.map((zone) => (
                <ZonePlot
                  key={zone.group}
                  zone={zone}
                  packages={zones.get(zone.group) ?? []}
                  density={density}
                  activeId={activeId}
                  onOpen={onOpen}
                  onInspect={inspect}
                  onEnterAisle={enterAisle}
                />
              ))}
            </FlipContainer>
            <div className="warehouse-floor__legend flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
              {types.map((type) => (
                <span key={type} className="warehouse-floor__legend-item warehouse-floor__legend-item--type flex items-center gap-1.5">
                  <span aria-hidden className="warehouse-floor__legend-box size-3 rounded-[2px]" style={{ backgroundColor: getTypeColor(type) }} />
                  {type}
                </span>
              ))}
              <span className="warehouse-floor__legend-item warehouse-floor__legend-item--overdue flex items-center gap-1.5">
                <span aria-hidden className="warehouse-floor__legend-box size-3 rounded-[2px] ring-2 ring-red-500" />
                Overdue
              </span>
              <span className="warehouse-floor__legend-item warehouse-floor__legend-item--soon flex items-center gap-1.5">
                <span aria-hidden className="warehouse-floor__legend-box size-3 rounded-[2px] ring-2 ring-amber-400" />
                Due soon
              </span>
              <span className="warehouse-floor__legend-item warehouse-floor__legend-item--express flex items-center gap-1.5">
                <span aria-hidden className="warehouse-floor__legend-dot size-2 rounded-full bg-red-500" />
                Express
              </span>
              <span className="warehouse-floor__legend-item warehouse-floor__legend-item--priority flex items-center gap-1.5">
                <span aria-hidden className="warehouse-floor__legend-dot size-2 rounded-full bg-orange-400" />
                Priority
              </span>
            </div>
          </>
        )}
      </div>

      <div className="warehouse-floor__side hidden lg:block">
        <div className="warehouse-floor__side-sticky sticky top-4">
          <PackageManifest
            workPackage={activePackage}
            zone={activeZone}
            counts={counts}
            lateCount={lateCount}
            total={workPackages.length}
            onOpen={onOpen}
          />
        </div>
      </div>
    </div>
  );
}
