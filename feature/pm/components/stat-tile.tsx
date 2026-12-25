/**
 * A small bordered figure: label (with an optional colour key), value, optional note. When it has
 * tickets, the value opens them in the page's tickets dialog. Used in the header of the balance
 * cards (Flow balance, Quality bug balance).
 */
import type { MemberTicketRef } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { TicketCountButton, type ShowTickets } from "./ticket-count-button";

export function StatTile({
  label,
  value,
  color,
  dim,
  note,
  tickets,
  onShowTickets,
  eventLabel,
  context = "Selected range",
  className,
}: Readonly<{
  label: string;
  value: string | number;
  /** Colour key matching the chart series. */
  color?: string;
  /** Fainter colour key, for a secondary series. */
  dim?: boolean;
  note?: string;
  tickets?: MemberTicketRef[];
  onShowTickets?: ShowTickets;
  /** Heading for the dialog's event-date column. */
  eventLabel?: string;
  /** Dialog subtitle. */
  context?: string;
  className?: string;
}>) {
  return (
    <div className={cn("stat-tile flex min-w-0 flex-col gap-0.5 rounded-md border px-3 py-2", className)}>
      <span className="stat-tile__label flex items-center gap-1.5 text-xs text-muted-foreground">
        {color ? <span aria-hidden className="size-2 rounded-sm" style={{ backgroundColor: color, opacity: dim ? 0.55 : 1 }} /> : null}
        {label}
      </span>
      {tickets && onShowTickets ? (
        <TicketCountButton
          tickets={tickets}
          onShow={onShowTickets}
          title={label}
          context={context}
          eventLabel={eventLabel}
          className="stat-tile__value self-start text-xl font-semibold tabular-nums font-number"
        >
          {value}
        </TicketCountButton>
      ) : (
        <span className="stat-tile__value text-xl font-semibold tabular-nums font-number">{value}</span>
      )}
      {note ? <span className="stat-tile__note truncate text-[11px] text-muted-foreground">{note}</span> : null}
    </div>
  );
}
