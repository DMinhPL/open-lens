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
  SidebarWinch,
  WINCH_BODY_ORIGIN,
  WINCH_PULLEY_ORIGIN,
  handPoint,
  pulleyTurn,
  type WinchPose,
} from "@/components/layout/sidebar-winch";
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
  X,
  Cog,
  ChevronsLeft,
} from "lucide-react";

const MEMBER_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tickets", label: "Tickets", icon: Ticket },
  { href: "/gantt", label: "Gantt", icon: Timer },
  { href: "/hierarchy", label: "Hierarchy", icon: GitBranch },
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
  const winchPose = useRef<WinchPose>({ lean: 0, reach: 0 });
  const winchTimeline = useRef<gsap.core.Timeline | null>(null);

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

  /** Draws the worker in the current pose: lean the body, slide the arms, keep the cable in their hands. */
  const renderWinchPose = () => {
    const root = sidebarRef.current;
    if (!root) return;
    const pose = winchPose.current;
    gsap.set(root.querySelector(".sidebar-winch__body"), {
      rotation: pose.lean,
      svgOrigin: WINCH_BODY_ORIGIN,
    });
    gsap.set(root.querySelectorAll(".sidebar-winch__arms"), { x: pose.reach });
    const hands = handPoint(pose);
    root
      .querySelector(".sidebar-winch__cable-haul")
      ?.setAttribute("x2", hands.x.toFixed(2));
    root
      .querySelector(".sidebar-winch__cable-haul")
      ?.setAttribute("y2", hands.y.toFixed(2));
  };

  // Switching tabs moves the carriage, and the worker at the winch does the moving: going up they lean
  // back and haul hand over hand; going down they lean in and pay the cable out. The pulley turns with
  // the cable, then the worker settles. First placement and reduced motion just place everything.
  useGSAP(
    () => {
      winchTimeline.current?.kill();
      const target = measureCarriage();
      if (!target) {
        gsap.set(".sidebar__rail-carriage", { autoAlpha: 0 });
        gsap.set(".sidebar__cable", { height: 0 });
        carriageY.current = null;
        return;
      }
      const from = carriageY.current;
      carriageY.current = target.y;
      const distance = from === null ? 0 : Math.abs(target.y - from);
      if (distance === 0 || window.matchMedia(MOTION_REDUCED).matches) {
        gsap.set(".sidebar__rail-carriage", target);
        gsap.set(".sidebar__cable", { height: target.y });
        winchPose.current = { lean: 0, reach: 0 };
        renderWinchPose();
        return;
      }

      const hauling = target.y < (from ?? 0);
      const travel = 0.45 + Math.min(distance, 320) / 640;
      const carriageEase = hauling ? "power2.inOut" : "back.out(1.3)";
      const pose = winchPose.current;
      const timeline = gsap.timeline({ onUpdate: renderWinchPose });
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
      winchTimeline.current = timeline;
    },
    { scope: sidebarRef, dependencies: [activeHref, mode] },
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
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="sidebar__close-button ml-auto rounded-md p-1 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:hidden"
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
