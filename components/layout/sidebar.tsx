"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/core/utils";
import { useAppSelector } from "@/core/store/hooks";
import { useMode } from "@/core/mode-context";
import { useSidebar } from "@/core/sidebar-context";
import { gsap, MOTION_REDUCED, useGSAP } from "@/core/motion/gsap";
import {
  REST_LEAN,
  RESTING_POSE,
  SidebarWinch,
  WINCH_PULLEY_ORIGIN,
  WORKING_POSE,
  drawWinch,
  isAtWork,
  mouthPoint,
  pulleyTurn,
  type WinchPose,
} from "@/components/layout/sidebar-winch";
import { addBackToWork, type WinchEffects } from "@/components/layout/winch-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  LayoutDashboard,
  Ticket,
  Users,
  FolderKanban,
  Settings,
  Telescope,
  GitBranch,
  Workflow,
  Timer,
  Gauge,
  CalendarDays,
  LayoutGrid,
  X,
  Cog,
  ChevronsLeft,
} from "lucide-react";

/** The winch's effect elements, as selectors resolved inside the sidebar's GSAP scope. */
const WINCH_EFFECTS: WinchEffects = {
  alert: ".sidebar-winch__alert",
  hat: ".sidebar-winch__hat",
  smoke: ".sidebar-winch__smoke",
  dust: ".sidebar-winch__dust",
  droppedCigarette: ".sidebar-winch__dropped-cigarette",
  droppedCigarettePaper: ".sidebar-winch__dropped-cigarette-paper",
  droppedCigaretteEmber: ".sidebar-winch__dropped-cigarette-ember",
};

/** Home page: the header plate links here, and the winch worker takes a break while it is open. */
const DEFAULT_ROUTE = "/dashboard";

const MEMBER_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tickets", label: "Tickets", icon: Ticket },
  { href: "/gantt", label: "Gantt", icon: Timer },
  { href: "/workload", label: "Workload", icon: Users },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/workflow-instructions", label: "Meeting → Tasks", icon: Workflow },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Project Manager mode's nav — team-wide pages only; single-user pages (Tickets/Gantt/...) don't apply here. */
const MANAGER_NAV_ITEMS = [
  { href: "/pm", label: "Team Overview", icon: Gauge },
  { href: "/pm/flow", label: "Flow Analytics", icon: GitBranch },
  { href: "/pm/quality", label: "Quality Analytics", icon: Gauge },
  { href: "/pm/stories", label: "Story Map", icon: LayoutGrid },
  { href: "/pm/daily", label: "Daily Monitor", icon: CalendarDays },
  { href: "/workload", label: "Workload", icon: Users },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/settings", label: "Settings", icon: Settings },
];

const SCREW_POSITION = {
  "top-left": "left-1 top-1",
  "top-right": "right-1 top-1",
  "bottom-left": "bottom-1 left-1",
  "bottom-right": "bottom-1 right-1",
} as const;

/** A recessed screw head, used on the corners of the header and footer plates. */
function Screw({
  position,
}: Readonly<{ position: keyof typeof SCREW_POSITION }>) {
  return (
    <span
      aria-hidden
      className={cn(
        `sidebar__screw sidebar__screw--${position} absolute size-1.5 rounded-full bg-sidebar-foreground/20 shadow-[inset_0_1px_1px_rgb(0_0_0/0.35)]`,
        SCREW_POSITION[position],
      )}
    >
      <span className="sidebar__screw-slot absolute inset-x-px top-1/2 h-px -translate-y-1/2 rotate-45 bg-sidebar-foreground/40" />
    </span>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const currentUser = useAppSelector((state) => state.user.info);
  const { mode } = useMode();
  const { isOpen, close, collapsed, toggleCollapsed } = useSidebar();
  const navItems = mode === "manager" ? MANAGER_NAV_ITEMS : MEMBER_NAV_ITEMS;
  // Most specific match wins: "/pm" is a prefix of "/pm/quality", so take the longest matching href.
  const activeHref = navItems
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .reduce<string | undefined>(
      (best, item) => (!best || item.href.length > best.length ? item.href : best),
      undefined,
    );

  const sidebarRef = useRef<HTMLElement>(null);
  /** Carriage y the last animation ended on; null until the first placement. */
  const carriageY = useRef<number | null>(null);
  const winchPose = useRef<WinchPose>({ ...WORKING_POSE });
  const winchTimeline = useRef<gsap.core.Timeline | null>(null);
  /** Breathing and snoring loop that runs while the worker rests on the default route. */
  const winchIdle = useRef<gsap.core.Timeline | null>(null);
  const resting =
    pathname === DEFAULT_ROUTE || pathname.startsWith(`${DEFAULT_ROUTE}/`);

  /** Where the carriage should sit for the active key, or null when no key is active. */
  const measureCarriage = () => {
    const activeKey = activeHref
      ? sidebarRef.current?.querySelector<HTMLElement>(
          `.sidebar__nav-item[data-href="${CSS.escape(activeHref)}"]`,
        )
      : null;
    return activeKey
      ? { y: activeKey.offsetTop, height: activeKey.offsetHeight, autoAlpha: 1 }
      : null;
  };

  /** Draws the worker in the current pose (see `drawWinch`). */
  const renderWinchPose = () => {
    const root = sidebarRef.current;
    if (root) drawWinch(root, winchPose.current);
  };

  /**
   * Smoke break loop while seated: raise the cigarette, take a drag (the ember glows), lower it,
   * then breathe the smoke out in a few puffs that drift up and fade. Slow breaths throughout.
   */
  const startWinchIdle = () => {
    const root = sidebarRef.current;
    if (!root) return;
    const pose = winchPose.current;
    const mouth = mouthPoint(RESTING_POSE);
    const idle = gsap.timeline({ repeat: -1, repeatDelay: 1.2, onUpdate: renderWinchPose });
    idle
      .to(pose, { lean: REST_LEAN + 1.2, duration: 2.1, ease: "sine.inOut", yoyo: true, repeat: 1 }, 0)
      .to(pose, { puff: 1, duration: 0.6, ease: "power2.inOut" }, 0.2)
      .to(pose, { puff: 0, duration: 0.7, ease: "power2.inOut" }, 1.6);
    root.querySelectorAll(".sidebar-winch__smoke").forEach((smoke, index) => {
      const at = 2 + index * 0.3;
      smoke.setAttribute("cx", mouth.x.toFixed(2));
      smoke.setAttribute("cy", mouth.y.toFixed(2));
      idle
        .set(smoke, { x: 0, y: 0, scale: 0.6, autoAlpha: 0, transformOrigin: "50% 50%" }, at)
        .to(smoke, { x: -2 + index * 1.5, y: -9, scale: 2.4, duration: 2.2, ease: "sine.out" }, at)
        .to(smoke, { autoAlpha: 1, duration: 0.3, ease: "power1.out" }, at)
        .to(smoke, { autoAlpha: 0, duration: 1.4, ease: "power1.in" }, at + 0.8);
    });
    winchIdle.current = idle;
  };

  // Switching tabs moves the carriage, and the worker at the winch does the moving: going up they lean
  // back and haul hand over hand; going down they lean in and pay the cable out. The pulley turns with
  // the cable, then the worker settles. On the default route they then drop the cable, sit on the
  // crate and smoke; leaving it ends the break, and they get up and grab the cable before hauling.
  // First placement and reduced motion just place everything in its final pose.
  useGSAP(
    () => {
      winchTimeline.current?.kill();
      winchIdle.current?.kill();
      winchIdle.current = null;
      // A cut-short break-over sequence can leave these mid-flight.
      gsap.set([".sidebar-winch__alert", ".sidebar-winch__dropped-cigarette", ".sidebar-winch__dust"], { autoAlpha: 0 });
      gsap.set(".sidebar-winch__hat", { y: 0 });

      const pose = winchPose.current;
      const wasResting = !isAtWork(pose);
      const target = measureCarriage();
      const from = carriageY.current;
      carriageY.current = target?.y ?? null;

      if (!target) {
        gsap.set(".sidebar__rail-carriage", { autoAlpha: 0 });
        gsap.set(".sidebar__cable", { height: 0 });
      }

      if (
        (target && from === null) ||
        window.matchMedia(MOTION_REDUCED).matches
      ) {
        if (target) {
          gsap.set(".sidebar__rail-carriage", target);
          gsap.set(".sidebar__cable", { height: target.y });
        }
        Object.assign(pose, resting ? RESTING_POSE : WORKING_POSE);
        gsap.set(".sidebar-winch__smoke", { autoAlpha: 0 });
        renderWinchPose();
        if (resting && !window.matchMedia(MOTION_REDUCED).matches) startWinchIdle();
        return;
      }

      const distance = target && from !== null ? Math.abs(target.y - from) : 0;
      if (target && distance === 0) gsap.set(".sidebar__rail-carriage", target);
      if (distance === 0 && resting && pose.rest === 1 && pose.cigarette === 1) {
        // Still on the default route (e.g. a mode switch): keep smoking.
        startWinchIdle();
        return;
      }

      const timeline = gsap.timeline({ onUpdate: renderWinchPose });

      if (wasResting && !resting) {
        // Break's over: startle, stand up, stamp the cigarette out, pick the cable up, tug (see winch-motion).
        addBackToWork(timeline, pose, WINCH_EFFECTS);
      }

      if (target && distance > 0) {
        const hauling = target.y < (from ?? 0);
        const travel = 0.45 + Math.min(distance, 320) / 640;
        const carriageEase = hauling ? "power2.inOut" : "back.out(1.3)";
        timeline
          // Brace: grab the cable.
          .to(pose, {
            lean: hauling ? 12 : -7,
            reach: hauling ? 1.5 : -3,
            duration: 0.18,
            ease: "power2.out",
          })
          .addLabel("move")
          .to(
            ".sidebar__rail-carriage",
            { ...target, duration: travel, ease: carriageEase },
            "move",
          )
          .to(
            ".sidebar__cable",
            { height: target.y, duration: travel, ease: carriageEase },
            "move",
          )
          .to(
            ".sidebar-winch__pulley",
            {
              rotation: `${hauling ? "+" : "-"}=${pulleyTurn(distance)}`,
              svgOrigin: WINCH_PULLEY_ORIGIN,
              duration: travel,
              ease: carriageEase,
            },
            "move",
          )
          // Hand over hand while the cable runs.
          .to(
            pose,
            {
              reach: hauling ? 4 : -0.5,
              duration: travel / 4,
              repeat: 3,
              yoyo: true,
              ease: "sine.inOut",
            },
            "move",
          )
          .to(
            ".sidebar__cog",
            { rotation: "+=60", duration: travel, ease: "back.out(2)" },
            "move",
          )
          // Let go and straighten up.
          .to(pose, {
            lean: 0,
            reach: 0,
            duration: 0.55,
            ease: "elastic.out(1, 0.45)",
          });
      }

      if (resting) {
        // Job done: let go of the cable, sit down on the crate and settle back, then light up.
        timeline
          .to(pose, { grip: 0, reach: 0, duration: 0.35, ease: "power2.in" }, "+=0.15")
          .to(pose, { rest: 1, duration: 0.75, ease: "power2.inOut" }, ">-0.05")
          .to(pose, { lean: REST_LEAN, duration: 0.6, ease: "sine.out" }, "<0.3")
          .to(pose, { cigarette: 1, puff: 0.7, duration: 0.45, ease: "power2.out" })
          .to(pose, { puff: 0, duration: 0.5, ease: "power2.inOut" })
          .call(startWinchIdle);
      }

      winchTimeline.current = timeline;
    },
    { scope: sidebarRef, dependencies: [activeHref, mode, resting] },
  );

  // Keys move when the panel reflows (resize, late font load, the user plate appearing): re-seat the carriage.
  useEffect(() => {
    const nav = sidebarRef.current?.querySelector(".sidebar__nav");
    if (!nav) return;
    const observer = new ResizeObserver(() => {
      if (winchTimeline.current?.isActive()) return;
      const target = measureCarriage();
      if (!target) return;
      carriageY.current = target.y;
      gsap.set(
        sidebarRef.current!.querySelector(".sidebar__rail-carriage"),
        target,
      );
      gsap.set(sidebarRef.current!.querySelector(".sidebar__cable"), {
        height: target.y,
      });
    });
    observer.observe(nav);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- measureCarriage only depends on activeHref
  }, [activeHref]);

  return (
    <>
      {isOpen && (
        <div
          className="sidebar__mobile-overlay fixed inset-0 z-40 bg-black/50 md:hidden"
          onClick={close}
          aria-hidden="true"
        />
      )}
      <aside
        ref={sidebarRef}
        className={cn(
          "sidebar glass-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-56 shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-r-transparent text-sidebar-foreground transition-[transform,width] duration-200 md:sticky md:top-0 md:z-0 md:translate-x-0",
          isOpen ? "sidebar--open translate-x-0" : "-translate-x-full",
          collapsed && "sidebar--collapsed md:w-16",
        )}
      >
        <div
          className={cn(
            "sidebar__header sidebar__plate relative mx-2 mt-1.5 flex h-[50px] items-center gap-2.5 rounded-lg border px-3",
            collapsed && "md:justify-center md:px-2",
          )}
        >
          <Screw position="top-left" />
          <Screw position="top-right" />
          <Screw position="bottom-left" />
          <Screw position="bottom-right" />
          <span className="sidebar__emblem relative grid size-8 shrink-0 place-items-center">
            <Cog
              aria-hidden
              className="sidebar__cog absolute size-8 text-sidebar-foreground/15"
              strokeWidth={1.5}
            />
            <Telescope
              className="sidebar__emblem-icon relative size-4"
              aria-hidden
            />
          </span>
          {/* The link's ::after stretches over the whole plate, so clicking anywhere on it goes home. */}
          <Link
            href={DEFAULT_ROUTE}
            onClick={close}
            aria-label="OpenLens: go to dashboard"
            title={collapsed ? "Dashboard" : undefined}
            className="sidebar__brand-link min-w-0 outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-ring/50"
          >
            {/* sr-only goes on the text, not the link: clipping the link would clip its ::after too. */}
            <span
              className={cn(
                "sidebar__brand flex min-w-0 flex-col leading-tight",
                collapsed && "md:sr-only",
              )}
            >
              <span className="sidebar__brand-name font-semibold">OpenLens</span>
              <span
                aria-hidden
                className="sidebar__brand-serial font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/50"
              >
                MK-II · {mode === "manager" ? "PM unit" : "Member unit"}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="sidebar__close-button relative z-10 ml-auto rounded-md p-1 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:hidden"
          >
            <X className="sidebar__close-icon size-4" />
          </button>
        </div>

        <div className="sidebar__section-label relative flex min-h-14 items-end gap-2 pb-1 pl-16 pr-4 pt-3">
          <SidebarWinch className="sidebar-winch sidebar__winch absolute bottom-0 left-0" />
          <span
            className={cn(
              "sidebar__section-label-text font-mono text-[9px] uppercase tracking-[0.25em] text-sidebar-foreground/45",
              collapsed && "md:sr-only",
            )}
          >
            Modules
          </span>
          <span
            aria-hidden
            className={cn(
              "sidebar__section-label-hatch mb-1 h-1.5 flex-1 rounded-sm",
              collapsed && "md:hidden",
            )}
          />
        </div>

        <nav className="sidebar__nav relative flex flex-1 flex-col gap-1 py-1 pl-5 pr-2">
          {/* Rail: a recessed groove with tick marks; the carriage slides along it to the active key. */}
          <span
            aria-hidden
            className="sidebar__rail absolute inset-y-1 left-2 w-1.5 rounded-full"
          />
          <span
            aria-hidden
            className="sidebar__cable absolute left-[10.5px] top-0 h-0 w-px bg-sidebar-foreground/70"
          />
          <span
            aria-hidden
            className="sidebar__rail-carriage invisible absolute left-[7px] top-0 w-2 rounded-sm bg-primary shadow-[0_0_8px] shadow-primary/50"
          />
          {navItems.map((item) => {
            const active = item.href === activeHref;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                data-href={item.href}
                onClick={close}
                aria-current={active ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  collapsed && "md:justify-center",
                  "sidebar__nav-item group/key flex min-h-[38px] items-center gap-2 rounded-md border px-2.5 py-2 text-sm font-medium transition-[background-color,box-shadow,color,transform] duration-150 active:translate-y-px",
                  active
                    ? "sidebar__nav-item--active border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground"
                    : "border-transparent text-sidebar-foreground/70 hover:border-sidebar-border hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon
                  className="sidebar__nav-icon size-4 shrink-0"
                  aria-hidden
                />
                <span
                  className={cn(
                    "sidebar__nav-label flex-1 truncate",
                    collapsed && "md:sr-only",
                  )}
                  title={item.label}
                >
                  {item.label}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "sidebar__nav-led size-1.5 shrink-0 rounded-full transition-colors",
                    collapsed && "md:hidden",
                    active
                      ? "sidebar__nav-led--on bg-primary shadow-[0_0_6px] shadow-primary"
                      : "sidebar__nav-led--off bg-sidebar-foreground/15 group-hover/key:bg-sidebar-foreground/40",
                  )}
                />
              </Link>
            );
          })}
        </nav>

        {/* Collapse lever: desktop only (the mobile drawer has its own close button). */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "sidebar__collapse-toggle sidebar__plate group/lever mx-2 mb-2 hidden items-center gap-2 rounded-lg border px-3 py-1.5 text-sidebar-foreground/60 transition-colors hover:text-sidebar-foreground md:flex",
            collapsed &&
              "sidebar__collapse-toggle--collapsed justify-center px-0",
          )}
        >
          <ChevronsLeft
            aria-hidden
            className={cn(
              "sidebar__collapse-icon size-4 shrink-0 transition-transform duration-300",
              collapsed && "sidebar__collapse-icon--collapsed rotate-180",
            )}
          />
          <span
            className={cn(
              "sidebar__collapse-label font-mono text-[9px] uppercase tracking-[0.25em]",
              collapsed && "sr-only",
            )}
          >
            Collapse
          </span>
        </button>

        {currentUser && (
          <div
            className={cn(
              "sidebar__user sidebar__plate relative mx-2 mb-2 flex items-center gap-2 rounded-lg border px-3 py-2.5",
              collapsed && "md:justify-center md:px-2",
            )}
          >
            <Screw position="top-left" />
            <Screw position="top-right" />
            <Avatar size="sm" className="sidebar__user-avatar">
              <AvatarImage
                className="sidebar__user-avatar-image"
                src={currentUser.avatar ?? undefined}
                alt={currentUser.name}
              />
              <AvatarFallback className="sidebar__user-avatar-fallback">
                {currentUser.name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span
              className={cn(
                "sidebar__user-text flex min-w-0 flex-col leading-tight",
                collapsed && "md:sr-only",
              )}
            >
              <span className="sidebar__user-name truncate text-sm font-medium">
                {currentUser.name}
              </span>
              <span className="sidebar__user-role flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/50">
                <span
                  aria-hidden
                  className="sidebar__user-role-mark size-1.5 rounded-full bg-sidebar-foreground/40"
                />
                {currentUser.admin ? "Admin operator" : "Operator"}
              </span>
            </span>
          </div>
        )}
      </aside>
    </>
  );
}
