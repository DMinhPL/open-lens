"use client";

/**
 * The unlocked chest (spec D21, D22, D34, D37): selecting an Epic or story battery
 * zooms into it, the lock shakes loose, the lid lifts and the contents spill out: child stories as
 * smaller batteries and the story's direct work as package cards. Selecting a child battery unlocks the next
 * level in place, from that battery, at any depth; a breadcrumb leads back up. It is a real dialog: focus is
 * trapped, Up a level and Esc step up one level (Esc closes at the top), the X closes from any level, and focus returns to the battery it came
 * from. Closing shrinks the chest back into the battery it was opened from. Reduced motion: fades only.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftIcon, CalendarIcon, CalendarPlusIcon, ChevronRightIcon, ExternalLinkIcon, LockOpenIcon, UserIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { buildStatusColorMap, getStatusColor } from "@/core/colors/status-colors";
import { getTypeColor } from "@/core/colors/type-colors";
import { byNewest, compareBoxes, type StoryBox } from "@/core/domain/story-map";
import type { MemberTicketRef } from "@/core/domain/types";
import { Flip, gsap, MOTION_OK, MOTION_REDUCED, useGSAP } from "@/core/motion/gsap";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { useAppSelector } from "@/core/store/hooks";
import { cn } from "@/core/utils";
import { STORY_STATE_META } from "../story-states";
import { StoryBattery } from "./story-battery";
import { boxTypeLabel, chargeColor, formatCreatedDate, formatTargetDate, IncompleteMark, percentLabel, slotFill, TypeTag } from "./story-parts";

export interface OpenCrate {
  box: StoryBox;
  /** The Epic (rack) the battery sits on. */
  rackTitle: string;
  /** The battery (or section) that was opened: the zoom starts from it and focus returns to it. */
  source: HTMLElement;
}

/** What the chest needs from the page to drill down. */
export interface ChestContext {
  /** Every story on the map by id: the chest follows `childStoryIds` through it, so data refreshes show up live. */
  boxById: ReadonlyMap<number, StoryBox>;
  /** Every box (Epic batteries included) by key, to keep the chest's top level live too. */
  boxByKey: ReadonlyMap<string, StoryBox>;
  loading: boolean;
  matches: ReadonlySet<number>;
  matchesInside: ReadonlyMap<number, number>;
}

type Transition = { kind: "open" } | { kind: "down"; origin: DOMRect } | { kind: "up"; focusId: number };

const EMPTY_STATUSES: ReadonlySet<string> = new Set();

const FILL_LABEL = { placed: "Done", qc: "In QC", outlined: "In work", empty: "Not started" } as const;

function CrateCard({ ticket, assignee, createdAt, url }: Readonly<{ ticket: MemberTicketRef; assignee: string; createdAt: string | undefined; url: string }>) {
  const color = getTypeColor(ticket.type);
  const created = formatCreatedDate(createdAt);
  const fill = slotFill(ticket);
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "story-crate__card relative flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-md border bg-card p-3 pl-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        ticket.overdue && "story-crate__card--overdue border-red-500/60",
      )}
    >
      <span aria-hidden className="story-crate__card-tape absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: color }} />
      <span className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          <TypeTag type={ticket.type} />
          <span className="font-number text-foreground">#{ticket.id}</span>
        </span>
        <span className="flex items-center gap-1.5">
          {ticket.overdue ? <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] text-white">Overdue</span> : null}
          <span className="rounded border px-1.5 py-0.5">{FILL_LABEL[fill]}</span>
        </span>
      </span>
      <span className="story-crate__card-subject line-clamp-2 text-sm leading-snug" title={ticket.subject}>
        {ticket.subject || "(no subject)"}
      </span>
      <span className="story-crate__card-meta flex flex-wrap items-center gap-1.5 text-[11px]">
        <StatusBadge status={ticket.status} />
        <span
          className={cn(
            "story-crate__pill story-crate__pill--assignee",
            assignee ? "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300" : "border-amber-500/40 bg-amber-500/10 italic text-amber-700 dark:text-amber-300",
          )}
          title={assignee ? `Assignee: ${assignee}` : "No assignee"}
        >
          <UserIcon aria-hidden className="size-3 shrink-0" />
          <span className="truncate">{assignee || "Unassigned"}</span>
        </span>
        {created ? (
          <span className="story-crate__pill story-crate__pill--created border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300" title={`Created ${created}`}>
            <CalendarPlusIcon aria-hidden className="size-3 shrink-0" />
            <span className="sr-only">Created </span>
            <span className="font-number">{created}</span>
          </span>
        ) : null}
        <span
          className={cn(
            "story-crate__pill story-crate__pill--deadline ml-auto",
            ticket.overdue
              ? "border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300"
              : ticket.deadline
                ? "border-zinc-400/40 bg-muted text-foreground"
                : "border-dashed border-zinc-400/60 text-muted-foreground",
          )}
          title={ticket.deadline ? `${ticket.overdue ? "Overdue, deadline" : "Deadline"} ${formatTargetDate(ticket.deadline)}` : "No deadline"}
        >
          <CalendarIcon aria-hidden className="size-3 shrink-0" />
          <span className="font-number">{ticket.deadline ? formatTargetDate(ticket.deadline) : "No deadline"}</span>
        </span>
      </span>
    </a>
  );
}

/** Status chips over the work cards: none selected shows all, any selection shows the union of those statuses. */
function StatusFilter({ tickets, selected, onChange }: Readonly<{ tickets: readonly MemberTicketRef[]; selected: ReadonlySet<string>; onChange: (next: Set<string>) => void }>) {
  const statuses = useAppSelector((state) => state.common.statuses);
  const colorMap = useMemo(() => buildStatusColorMap(statuses), [statuses]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const ticket of tickets) map.set(ticket.status, (map.get(ticket.status) ?? 0) + 1);
    return [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [tickets]);
  const toggle = (status: string) => {
    const next = new Set(selected);
    if (next.has(status)) next.delete(status);
    else next.add(status);
    onChange(next);
  };
  const chip = "story-crate__filter-chip inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="story-crate__filter flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter work by status">
      <button type="button" aria-pressed={selected.size === 0} onClick={() => onChange(new Set())} className={cn(chip, selected.size === 0 ? "border-foreground/40 bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
        All <span className="font-number opacity-80">{tickets.length}</span>
      </button>
      {counts.map(([status, count]) => {
        const active = selected.has(status);
        const color = getStatusColor(status, colorMap);
        return (
          <button
            key={status}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(status)}
            className={cn(chip, active ? "font-medium" : "text-muted-foreground hover:bg-muted")}
            style={active ? { color, borderColor: color, backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` } : undefined}
          >
            <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
            {status} <span className="font-number opacity-80">{count}</span>
          </button>
        );
      })}
    </div>
  );
}

export function StoryCrateView({ crate, context, onClosed }: Readonly<{ crate: OpenCrate | null; context: ChestContext; onClosed: () => void }>) {
  const { settings } = useOpSettings();
  // State, not a ref: Radix mounts the portal a pass after `open` flips, so the animation must wait for the panel node.
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  // Story ids opened below the root, tied to the crate they belong to so a new crate starts at its root.
  const [trail, setTrail] = useState<{ crate: OpenCrate | null; path: number[] }>({ crate: null, path: [] });
  const transitionRef = useRef<Transition>({ kind: "open" });
  const titleRef = useRef<HTMLHeadingElement>(null);
  const sourceRef = useRef<HTMLElement | null>(null);
  const closingRef = useRef(false);
  const openedCrateRef = useRef<OpenCrate | null>(null);

  const path = trail.crate === crate ? trail.path : [];
  const root = crate ? (context.boxByKey.get(crate.box.key) ?? crate.box) : null;
  const levels = root ? [root, ...path.map((id) => context.boxById.get(id)).filter((box): box is StoryBox => !!box)] : [];
  const box = levels.at(-1) ?? null;
  const levelKey = levels.map((level) => level.id).join(">");

  useGSAP(
    () => {
      if (!crate || !panel) return;
      sourceRef.current = crate.source;
      if (openedCrateRef.current !== crate) {
        // A newly opened chest always zooms out of its battery, whatever level the last one ended on.
        openedCrateRef.current = crate;
        transitionRef.current = { kind: "open" };
        closingRef.current = false;
      }
      const transition = transitionRef.current;
      const inPanel = gsap.utils.selector(panel);
      const items = inPanel(".story-crate__item");
      const body = inPanel(".story-crate__body")[0] as HTMLElement | undefined;
      if (transition.kind === "down" && body) body.scrollTop = 0;
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        const timeline = gsap.timeline({ defaults: { ease: "power3.out" } });
        if (transition.kind === "open") {
          // Flip.fit gives the transform that lays the full view over the clicked battery; tween from there to its own place.
          const fromCore = Flip.fit(panel, crate.source, { scale: true, getVars: true }) as gsap.TweenVars;
          timeline.fromTo(panel, { ...fromCore, opacity: 0.4 }, { x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, duration: 0.32 });
        }
        if (transition.kind === "up") {
          timeline.fromTo(items, { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.2, stagger: { amount: Math.min(0.12, items.length * 0.015) } });
        } else {
          // Unlock: the lock shakes loose, the lid swings up, the contents spill out of the battery that was opened.
          const origin = transition.kind === "down" ? transition.origin : body?.getBoundingClientRect();
          timeline
            .set(inPanel(".story-crate__lid"), { rotationX: 0, yPercent: 0, opacity: 1 })
            .set(inPanel(".story-crate__lock"), { opacity: 1, scale: 1, rotation: 0 })
            .set(items, { opacity: 0 })
            .to(inPanel(".story-crate__lock"), { keyframes: { rotation: [0, -14, 12, -8, 6, 0] }, duration: 0.3, ease: "none" })
            .to(inPanel(".story-crate__lock"), { scale: 1.5, opacity: 0, duration: 0.14, ease: "power2.in" })
            .to(inPanel(".story-crate__lid"), { rotationX: -105, yPercent: -12, opacity: 0, duration: 0.26, ease: "power2.in" }, "<")
            .fromTo(
              items,
              {
                opacity: 0,
                scale: 0.35,
                x: (_index: number, item: Element) => (origin ? origin.left + origin.width / 2 - centerX(item) : 0),
                y: (_index: number, item: Element) => (origin ? origin.top + origin.height / 2 - centerY(item) : 28),
              },
              { opacity: 1, scale: 1, x: 0, y: 0, duration: 0.42, ease: "back.out(1.3)", stagger: { amount: Math.min(0.22, items.length * 0.025) } },
              "-=0.06",
            );
        }
      });
      media.add(MOTION_REDUCED, () => {
        gsap.set([inPanel(".story-crate__lid"), inPanel(".story-crate__lock")], { opacity: 0 });
        gsap.fromTo(transition.kind === "open" ? panel : items, { opacity: 0 }, { opacity: 1, duration: 0.15, ease: "none" });
      });
      return () => media.revert();
    },
    { dependencies: [crate, panel, levelKey], revertOnUpdate: true },
  );

  // Focus follows the drill: into the new level's title going down, back onto the battery we came from going up.
  useEffect(() => {
    if (!crate || !panel) return;
    const transition = transitionRef.current;
    if (transition.kind === "down") titleRef.current?.focus();
    if (transition.kind === "up") panel.querySelector<HTMLElement>(`[data-story-battery="${transition.focusId}"]`)?.focus();
  }, [crate, panel, levelKey]);

  const goTo = (depth: number) => {
    if (!crate || depth >= path.length) return;
    transitionRef.current = { kind: "up", focusId: path[depth] };
    setTrail({ crate, path: path.slice(0, depth) });
  };
  const drill = (child: StoryBox, source: HTMLElement) => {
    if (!crate) return;
    transitionRef.current = { kind: "down", origin: source.getBoundingClientRect() };
    setTrail({ crate, path: [...path, child.id] });
  };

  const requestClose = () => {
    if (closingRef.current || !crate || !panel) {
      if (!closingRef.current) onClosed();
      return;
    }
    closingRef.current = true;
    const target = crate.source.isConnected ? crate.source : document.querySelector<HTMLElement>(`[data-story-section="${crate.box.key}"]`);
    const media = gsap.matchMedia();
    media.add(MOTION_OK, () => {
      const toCore = target ? (Flip.fit(panel, target, { scale: true, getVars: true }) as gsap.TweenVars) : {};
      gsap.to(panel, { ...toCore, opacity: 0, duration: 0.26, ease: "power2.in", onComplete: onClosed });
    });
    media.add(MOTION_REDUCED, () => {
      gsap.to(panel, { opacity: 0, duration: 0.15, ease: "none", onComplete: onClosed });
    });
  };
  const stepBack = () => (path.length > 0 ? goTo(path.length - 1) : requestClose());

  const meta = box ? STORY_STATE_META[box.state] : null;
  // Newest created first (D43). Sorted here as well as in computeStoryMap, so a report cached before an order change still shows right.
  const childCores = box ? box.childStoryIds.map((id) => context.boxById.get(id)).filter((child): child is StoryBox => !!child).sort(compareBoxes) : [];
  const directWork = box ? [...box.children].sort((a, b) => byNewest({ createdAt: box.created?.[a.id] ?? null, id: a.id }, { createdAt: box.created?.[b.id] ?? null, id: b.id })) : [];
  // Status filter for the work cards, tied to the level it was set on so another level starts unfiltered.
  const [statusFilter, setStatusFilter] = useState<{ levelKey: string; statuses: Set<string> }>({ levelKey: "", statuses: new Set() });
  const selectedStatuses = statusFilter.levelKey === levelKey ? statusFilter.statuses : EMPTY_STATUSES;
  const shownWork = selectedStatuses.size ? directWork.filter((ticket) => selectedStatuses.has(ticket.status)) : directWork;

  return (
    <Dialog open={crate !== null} onOpenChange={(open) => (open ? undefined : requestClose())}>
      <DialogContent
        ref={setPanel}
        showCloseButton={false}
        onEscapeKeyDown={(event) => {
          if (path.length === 0) return;
          event.preventDefault();
          stepBack();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const source = sourceRef.current;
          (source?.isConnected ? source : crate ? document.querySelector<HTMLElement>(`[data-story-section="${crate.box.key}"]`) : null)?.focus();
        }}
        className="story-crate top-3 left-3 right-3 bottom-3 flex w-auto max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:top-6 sm:left-6 sm:right-6 sm:bottom-6 sm:max-w-none data-open:animate-none data-closed:animate-none"
        style={{ perspective: "900px", animation: "none" }}
      >
        {crate && box && meta ? (
          <>
            <div className="story-crate__header relative z-10 flex flex-col gap-3 border-b bg-card/95 px-4 pb-4 pt-3 shadow-sm backdrop-blur sm:px-6">
              <div className="story-crate__topbar flex items-center gap-2 pr-10">
                {path.length > 0 ? (
                  <Button type="button" variant="ghost" size="icon-sm" onClick={stepBack} aria-label="Up a level" title="Up a level (Esc)" className="story-crate__up shrink-0">
                    <ArrowLeftIcon className="size-4" aria-hidden />
                  </Button>
                ) : null}
                <nav aria-label="Chest levels" className="story-crate__breadcrumb flex min-w-0 flex-wrap items-center gap-1 text-xs text-muted-foreground">
                  <span>{crate.rackTitle}</span>
                  {levels.map((level, depth) => (
                    <span key={level.key} className="flex min-w-0 items-center gap-1">
                      <ChevronRightIcon className="size-3 shrink-0" aria-hidden />
                      {depth === levels.length - 1 ? (
                        <span aria-current="location" className="max-w-56 truncate text-foreground" title={level.title}>
                          {level.title}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => goTo(depth)}
                          title={level.title}
                          className="max-w-40 truncate rounded hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {level.title}
                        </button>
                      )}
                    </span>
                  ))}
                </nav>
              </div>
              <Button type="button" variant="ghost" size="icon-sm" onClick={requestClose} aria-label="Close" title="Close" className="story-crate__close absolute right-3 top-2.5 sm:right-4">
                <XIcon className="size-4" aria-hidden />
              </Button>

              <div className="story-crate__main flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div className="story-crate__heading flex min-w-0 flex-1 items-start gap-3">
                  <span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-full" style={{ backgroundColor: meta.color, boxShadow: `0 0 8px ${meta.color}` }} />
                  <div className="flex min-w-0 flex-col gap-1">
                    <DialogTitle ref={titleRef} tabIndex={-1} className="story-crate__title flex flex-wrap items-center gap-x-2 gap-y-1 text-lg leading-snug outline-none">
                      {box.id > 0 ? (
                        <a
                          href={getWorkPackageUrl(settings?.instanceUrl, box.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Open ${box.kind === "story" ? "the story" : "the Epic"} in OpenProject`}
                          className="story-crate__title-link group/title inline-flex items-center gap-1.5 rounded hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="group-hover/title:underline">{box.title}</span>
                          <ExternalLinkIcon className="size-4 shrink-0 text-muted-foreground group-hover/title:text-primary" aria-hidden />
                          <span className="sr-only">(opens in OpenProject)</span>
                        </a>
                      ) : (
                        <span>{box.title}</span>
                      )}
                      <TypeTag type={boxTypeLabel(box)} className="text-[11px]" />
                      {box.kind === "story" || (box.kind === "epic" && box.id > 0) ? <span className="font-number text-sm text-muted-foreground">#{box.id}</span> : null}
                    </DialogTitle>
                    <DialogDescription className="story-crate__description flex flex-wrap items-center gap-x-2 text-xs">
                      <span style={{ color: meta.color }}>{meta.label}</span>
                      {box.releaseStatus ? <span>· {box.releaseStatus}</span> : null}
                      <span className={cn(box.overdue && "text-red-600 dark:text-red-400")}>· target {formatTargetDate(box.targetDate)}</span>
                      {formatCreatedDate(box.createdAt) ? <span>· created <span className="font-number">{formatCreatedDate(box.createdAt)}</span></span> : null}
                      {levels.length > 1 ? <span>· level {levels.length}</span> : null}
                    </DialogDescription>
                  </div>
                </div>

                <div className="story-crate__summary flex flex-col items-end gap-1.5">
                  <div className="flex items-center gap-2">
                    <IncompleteMark box={box} loading={context.loading} />
                    <span aria-hidden className="story-crate__charge h-2 w-28 overflow-hidden rounded-full bg-muted">
                      {box.progressPercent ? (
                        <span className="progress-shimmer block h-full rounded-full" style={{ width: `${box.progressPercent}%`, backgroundColor: chargeColor(box.progressPercent) ?? undefined }} />
                      ) : null}
                    </span>
                    <span className="font-number text-2xl font-semibold leading-none">{percentLabel(box)}</span>
                  </div>
                  <ul className="story-crate__stats flex flex-wrap justify-end gap-1.5 text-[11px] text-muted-foreground" aria-label="Roll-up">
                    <CrateStat label="done" value={`${box.done}/${box.total}`} />
                    {box.inQc ? <CrateStat label="in QC" value={box.inQc} /> : null}
                    {box.remaining ? <CrateStat label="remaining" value={box.remaining} /> : null}
                    {box.overdueCount ? <CrateStat label="overdue" value={box.overdueCount} alert /> : null}
                    {box.cancelled ? <CrateStat label="cancelled" value={box.cancelled} /> : null}
                  </ul>
                </div>
              </div>
            </div>

            <div className="story-crate__body relative min-h-0 flex-1 overflow-auto bg-[linear-gradient(135deg,rgb(180_130_70/0.10),rgb(120_80_40/0.06))] p-4 sm:p-6">
              <div
                aria-hidden
                className="story-crate__lid pointer-events-none absolute inset-0 z-10 origin-top rounded-b-md border border-amber-900/30 bg-[repeating-linear-gradient(90deg,rgb(180_120_60/0.95)_0_38px,rgb(150_95_45/0.95)_38px_40px)] opacity-0 shadow-lg"
              />
              {/* The lid covers the whole chest body and the lock sits in its middle; centred by a flex wrapper, never by
                  translate, because GSAP owns the lock's transform while it shakes and pops. */}
              <div aria-hidden className="story-crate__lock-slot pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                <span className="story-crate__lock grid size-14 place-items-center rounded-full border-2 border-amber-400 bg-amber-950 text-amber-300 opacity-0 shadow-[0_0_16px_rgb(251_191_36/0.6)]">
                  <LockOpenIcon className="size-7" />
                </span>
              </div>

              {childCores.length === 0 && directWork.length === 0 ? (
                <p className="story-crate__empty story-crate__item grid h-40 place-items-center text-sm text-muted-foreground">This chest is empty: no child stories and no eligible Task, Bug or Feedback.</p>
              ) : (
                <div className="story-crate__levels flex flex-col gap-6">
                  {childCores.length > 0 ? (
                    <section className="story-crate__cores flex flex-col gap-2" aria-label="Child stories">
                      <h3 className="text-xs text-muted-foreground">
                        {box.kind === "epic" ? "Stories" : "Child stories"} <span className="font-number">({childCores.length})</span>: select one to unlock it
                      </h3>
                      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                        {childCores.map((child) => (
                          <li key={child.id} className="story-crate__item min-w-0">
                            <StoryBattery
                              box={child}
                              size="md"
                              onOpen={drill}
                              loading={context.loading}
                              matched={context.matches.has(child.id)}
                              matchesInside={context.matchesInside.get(child.id) ?? 0}
                            />
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                  {directWork.length > 0 ? (
                    <section className="story-crate__work flex flex-col gap-2" aria-label="Direct work">
                      <div className="story-crate__work-head flex flex-wrap items-center justify-between gap-2">
                        {childCores.length > 0 ? (
                          <h3 className="text-xs text-muted-foreground">
                            {box.kind === "epic" ? "Epic work" : "Direct work"}{" "}
                            <span className="font-number">({selectedStatuses.size ? `${shownWork.length} of ${directWork.length}` : directWork.length})</span>
                          </h3>
                        ) : (
                          <span />
                        )}
                        {directWork.length > 1 ? <StatusFilter tickets={directWork} selected={selectedStatuses} onChange={(statuses) => setStatusFilter({ levelKey, statuses })} /> : null}
                      </div>
                      {shownWork.length === 0 ? <p className="story-crate__work-empty rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">No work in the selected statuses.</p> : null}
                      <ul className="story-crate__cards grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                        {shownWork.map((ticket) => (
                          <li key={ticket.id} className="story-crate__item min-w-0">
                            <CrateCard ticket={ticket} assignee={box.assignees[ticket.id] ?? ""} createdAt={box.created[ticket.id]} url={getWorkPackageUrl(settings?.instanceUrl, ticket.id)} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}
                </div>
              )}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CrateStat({ label, value, alert = false }: Readonly<{ label: string; value: number | string; alert?: boolean }>) {
  return (
    <li className={cn("rounded-full border bg-background/60 px-2 py-0.5", alert && "border-red-500/50 text-red-600 dark:text-red-400")}>
      <span className={cn("font-number", !alert && "text-foreground")}>{value}</span> {label}
    </li>
  );
}

function centerX(element: Element): number {
  const rect = element.getBoundingClientRect();
  return rect.left + rect.width / 2;
}

function centerY(element: Element): number {
  const rect = element.getBoundingClientRect();
  return rect.top + rect.height / 2;
}
