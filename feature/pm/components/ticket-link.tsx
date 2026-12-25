"use client";

/**
 * A ticket as a link to OpenProject, the way every PM report table and timeline shows it:
 * "#id", subject, optional type badge, and an external-link icon on hover.
 *
 * - `variant="inline"` (default): everything on one line (Flow aging, Time in Pending, Daily movements).
 * - `variant="stacked"`: subject on top, "#id · type · assignee" under it, so the subject keeps its
 *   width in half-width cards (Daily lists).
 *
 * Hover styling follows the nearest `group/row` (a clickable table row, see {@link ticketRowClick})
 * and the link's own hover, so it works inside and outside tables.
 */
import type { MouseEvent } from "react";
import { useCallback } from "react";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { cn } from "@/core/utils";

/** Builds OpenProject ticket URLs for the configured instance. */
export function useTicketUrl(): (ticketId: number) => string {
  const { settings } = useOpSettings();
  const instanceUrl = settings?.instanceUrl;
  return useCallback((ticketId: number) => getWorkPackageUrl(instanceUrl, ticketId), [instanceUrl]);
}

/**
 * Row `onClick` that opens the ticket: the whole row is a target, while the link inside still
 * handles keyboard, middle-click and copy-link. Pair with `className="group/row cursor-pointer"`.
 */
export function ticketRowClick(url: string) {
  return (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("a")) return;
    window.open(url, "_blank", "noopener,noreferrer");
  };
}

const HOVER_TEXT = "group-hover/row:text-primary group-hover/ticket:text-primary";
const HOVER_UNDERLINE = "group-hover/row:underline group-hover/ticket:underline";
const HOVER_ICON = "opacity-0 transition-opacity group-hover/row:opacity-100 group-hover/ticket:opacity-100";

function TypeBadge({ type, className }: Readonly<{ type: string; className?: string }>) {
  return (
    <Badge variant="outline" className={cn("ticket-link__type shrink-0 font-normal text-muted-foreground", className)}>
      {type}
    </Badge>
  );
}

export function TicketLink({
  id,
  subject,
  href,
  type,
  assignee,
  variant = "inline",
  className,
}: Readonly<{
  id: number;
  subject: string | null | undefined;
  href: string;
  /** Shown as a small badge when given. */
  type?: string;
  /** Stacked variant only: shown in the meta line; `null` shows "Unassigned". */
  assignee?: string | null;
  variant?: "inline" | "stacked";
  className?: string;
}>) {
  const idLabel = <span className={cn("ticket-link__id shrink-0 font-number text-xs text-muted-foreground", HOVER_TEXT)}>#{id}</span>;
  const icon = <ExternalLink className={cn("ticket-link__icon size-3 shrink-0 text-muted-foreground", HOVER_ICON)} aria-hidden />;
  const link = (children: React.ReactNode, linkClassName?: string) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={subject ?? undefined}
      className={cn(
        "ticket-link group/ticket flex min-w-0 items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        linkClassName,
      )}
    >
      {children}
    </a>
  );

  if (variant === "stacked") {
    return (
      <div className={cn("ticket-link--stacked min-w-0", className)}>
        {link(
          <>
            <span className={cn("ticket-link__subject truncate", HOVER_UNDERLINE)}>{subject || "(no subject)"}</span>
            {icon}
          </>,
          "gap-1.5",
        )}
        <span className="ticket-link__meta mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          {idLabel}
          {type ? <TypeBadge type={type} className="h-4 px-1 text-[10px]" /> : null}
          {assignee !== undefined ? (
            <span className={cn("ticket-link__assignee truncate", !assignee && "italic")}>{assignee || "Unassigned"}</span>
          ) : null}
        </span>
      </div>
    );
  }

  return link(
    <>
      {idLabel}
      {subject ? <span className={cn("ticket-link__subject truncate", HOVER_UNDERLINE)}>{subject}</span> : null}
      {type ? <TypeBadge type={type} className="px-1.5 text-[10px]" /> : null}
      {icon}
    </>,
    cn("gap-2", className),
  );
}
