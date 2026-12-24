"use client";

/**
 * A ticket count that opens the exact tickets behind it (the page's MemberTicketsDialog).
 * Used for every count with a ticket list on the PM reports (Flow, Quality, Daily), so they all look and behave alike.
 */
import type { ReactNode } from "react";
import { List } from "lucide-react";
import type { MemberTicketRef } from "@/core/domain/types";
import { cn } from "@/core/utils";

/** Opens the tickets dialog: `title` · `context` (n). `eventLabel` adds a date column read from `eventAt`. */
export type ShowTickets = (title: string, context: string, tickets: MemberTicketRef[], eventLabel?: string) => void;

/** Drops repeats (a ticket can appear in several weeks), keeping the first. */
export function uniqueTickets(lists: readonly (readonly MemberTicketRef[])[]): MemberTicketRef[] {
  return [...new Map(lists.flat().map((ticket) => [ticket.id, ticket])).values()];
}

export function TicketCountButton({
  tickets,
  onShow,
  title,
  context,
  children,
  className,
  showIcon = true,
  eventLabel,
}: Readonly<{
  /** Heading for the dialog's event-date column, when the tickets carry `eventAt`. */
  eventLabel?: string;
  tickets: MemberTicketRef[];
  onShow: ShowTickets;
  title: string;
  context: string;
  /** What to display; defaults to the ticket count. */
  children?: ReactNode;
  className?: string;
  showIcon?: boolean;
}>) {
  const empty = tickets.length === 0;
  return (
    <button
      type="button"
      disabled={empty}
      onClick={() => onShow(title, context, tickets, eventLabel)}
      title={empty ? "No tickets" : `View ${tickets.length} ticket${tickets.length === 1 ? "" : "s"}`}
      className={cn(
        "ticket-count-button group/count inline-flex items-center gap-1 rounded-sm text-left underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        empty ? "cursor-default" : "cursor-pointer hover:text-primary hover:underline",
        className,
      )}
    >
      {children ?? tickets.length}
      {showIcon && !empty ? (
        <List className="ticket-count-button__icon size-3.5 shrink-0 opacity-0 transition-opacity group-hover/count:opacity-70 group-focus-visible/count:opacity-70" aria-hidden />
      ) : null}
    </button>
  );
}
