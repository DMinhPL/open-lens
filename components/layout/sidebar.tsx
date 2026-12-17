"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/core/utils";
import { useAppSelector } from "@/core/store/hooks";
import { useMode } from "@/core/mode-context";
import { useSidebar } from "@/core/sidebar-context";
import { gsap, MOTION_OK, useGSAP } from "@/core/motion/gsap";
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
  X,
  Cog,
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
  { href: "/workload", label: "Workload", icon: Users },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** A recessed screw head, used on the corners of the header and footer plates. */
function Screw({ className }: Readonly<{ className?: string }>) {
  return (
    <span
      aria-hidden
      className={cn(
        "sidebar__screw absolute size-1.5 rounded-full bg-sidebar-foreground/20 shadow-[inset_0_1px_1px_rgb(0_0_0/0.35)]",
        className,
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
  const { isOpen, close } = useSidebar();
  const navItems = mode === "manager" ? MANAGER_NAV_ITEMS : MEMBER_NAV_ITEMS;
  const activeHref = navItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  )?.href;

  const scope = useRef<HTMLElement>(null);
  const hasPlacedCarriage = useRef(false);

  // The carriage rides the rail to the active key: placed instantly on first paint, then slid with a
  // small mechanical overshoot on every navigation. The header cog turns a notch at the same time.
  useGSAP(
    () => {
      const root = scope.current;
      const carriage = root?.querySelector<HTMLElement>(
        ".sidebar__rail-carriage",
      );
      if (!root || !carriage) return;
      const key = activeHref
        ? root.querySelector<HTMLElement>(
            `.sidebar__nav-item[data-href="${CSS.escape(activeHref)}"]`,
          )
        : null;
      if (!key) {
        gsap.set(carriage, { autoAlpha: 0 });
        return;
      }
      const target = {
        y: key.offsetTop,
        height: key.offsetHeight,
        autoAlpha: 1,
      };
      const media = gsap.matchMedia();
      media.add(MOTION_OK, () => {
        if (hasPlacedCarriage.current) {
          gsap.to(carriage, {
            ...target,
            duration: 0.5,
            ease: "back.out(1.7)",
          });
          gsap.to(".sidebar__cog", {
            rotation: "+=60",
            duration: 0.5,
            ease: "back.out(2)",
          });
        } else {
          gsap.set(carriage, target);
        }
      });
      media.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set(carriage, target);
      });
      hasPlacedCarriage.current = true;
    },
    { scope, dependencies: [activeHref, mode] },
  );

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
        ref={scope}
        className={cn(
          "sidebar glass-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-56 shrink-0 flex-col overflow-y-auto border-r border-r-transparent text-sidebar-foreground transition-transform duration-200 md:sticky md:top-0 md:z-0 md:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="sidebar__header sidebar__plate relative mx-2 mt-2 flex h-14 items-center gap-2.5 rounded-lg border px-3">
          <Screw className="left-1 top-1" />
          <Screw className="right-1 top-1" />
          <Screw className="bottom-1 left-1" />
          <Screw className="bottom-1 right-1" />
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
          <span className="sidebar__brand flex min-w-0 flex-col leading-tight">
            <span className="sidebar__brand-name font-semibold">OpenLens</span>
            <span className="sidebar__brand-serial font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/50">
              MK-II · {mode === "manager" ? "PM unit" : "Member unit"}
            </span>
          </span>
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="sidebar__close-button ml-auto rounded-md p-1 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground md:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="sidebar__section-label flex items-center gap-2 px-4 pb-1 pt-4">
          <span className="sidebar__section-label-text font-mono text-[9px] uppercase tracking-[0.25em] text-sidebar-foreground/45">
            Modules
          </span>
          <span
            aria-hidden
            className="sidebar__section-label-hatch h-1.5 flex-1 rounded-sm"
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
            className="sidebar__rail-carriage invisible absolute left-[7px] top-0 w-2 rounded-sm bg-primary shadow-[0_0_8px] shadow-primary/50"
          />
          {navItems.map((item, index) => {
            const active = item.href === activeHref;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                data-href={item.href}
                onClick={close}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "sidebar__nav-item group/key flex items-center gap-2 rounded-md border px-2.5 py-2 text-sm font-medium transition-[background-color,box-shadow,color,transform] duration-150 active:translate-y-px",
                  active
                    ? "sidebar__nav-item--active border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground"
                    : "border-transparent text-sidebar-foreground/70 hover:border-sidebar-border hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                <span className="sidebar__nav-index w-4 font-mono text-[9px] tabular-nums text-sidebar-foreground/40">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <Icon
                  className="sidebar__nav-icon size-4 shrink-0"
                  aria-hidden
                />
                <span className="sidebar__nav-label flex-1 truncate">
                  {item.label}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "sidebar__nav-led size-1.5 shrink-0 rounded-full transition-colors",
                    active
                      ? "sidebar__nav-led--on bg-primary shadow-[0_0_6px] shadow-primary"
                      : "bg-sidebar-foreground/15 group-hover/key:bg-sidebar-foreground/40",
                  )}
                />
              </Link>
            );
          })}
        </nav>

        {currentUser && (
          <div className="sidebar__user sidebar__plate relative mx-2 mb-2 flex items-center gap-2 rounded-lg border px-3 py-2.5">
            <Screw className="left-1 top-1" />
            <Screw className="right-1 top-1" />
            <Avatar size="sm" className="sidebar__user-avatar">
              <AvatarImage
                src={currentUser.avatar ?? undefined}
                alt={currentUser.name}
              />
              <AvatarFallback>
                {currentUser.name.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="sidebar__user-text flex min-w-0 flex-col leading-tight">
              <span className="sidebar__user-name truncate text-sm font-medium">
                {currentUser.name}
              </span>
              <span className="sidebar__user-status flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/50">
                <span
                  aria-hidden
                  className="sidebar__user-status-led size-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px] shadow-emerald-500"
                />
                Operator online
              </span>
            </span>
          </div>
        )}
      </aside>
    </>
  );
}
