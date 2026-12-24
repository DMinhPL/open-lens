"use client";

/**
 * The ticket table used by every Daily Monitor list: ticket (subject, then id · type · assignee) and
 * the list's own columns. A row, or its ticket link, opens the work package in OpenProject in a new tab.
 */
import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DailyReportTicket, MemberTicketRef } from "@/core/domain/types";
import { TicketLink, ticketRowClick, useTicketUrl } from "@/feature/pm/components/ticket-link";
import { cn } from "@/core/utils";
import { DEV_WORK_TYPE_KEYS, toDevWorkType } from "@/core/domain/work-types";

/** Daily tickets in the shape the shared tickets dialog lists. */
export function toMemberTickets(tickets: readonly DailyReportTicket[], overdue = false): MemberTicketRef[] {
  return tickets.map((ticket) => {
    const type = toDevWorkType(ticket.type);
    return {
      id: ticket.id,
      subject: ticket.subject,
      type: ticket.type,
      status: ticket.status,
      deadline: ticket.deadline,
      typeColumn: type ? DEV_WORK_TYPE_KEYS[type] : "other",
      statusColumn: "active",
      overdue,
    };
  });
}

export interface DailyColumn {
  key: string;
  label: string;
  className?: string;
  render: (ticket: DailyReportTicket) => ReactNode;
}

const DEADLINE_FORMATTER = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** A yyyy-MM-dd deadline as "5 Dec". */
export function formatDeadline(deadline: string | null): string {
  if (!deadline) return "—";
  const date = new Date(`${deadline}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? deadline : DEADLINE_FORMATTER.format(date);
}

export function DailyTicketTable({
  tickets,
  columns,
  empty,
  className,
}: Readonly<{ tickets: DailyReportTicket[]; columns: DailyColumn[]; empty: string; className?: string }>) {
  const ticketUrl = useTicketUrl();
  if (tickets.length === 0)
    return <p className={cn("daily-ticket-table__empty rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground", className)}>{empty}</p>;
  return (
    // Only this area scrolls; the Table's own container is overflow-visible so the headings can stick.
    <div className={cn("daily-ticket-table max-h-80 overflow-auto rounded-md border *:data-[slot=table-container]:overflow-visible", className)}>
      <Table className="daily-ticket-table__table">
        <TableHeader className="daily-ticket-table__head sticky top-0 z-10 bg-card">
          <TableRow>
            <TableHead className="daily-ticket-table__column daily-ticket-table__column--ticket">Ticket</TableHead>
            {columns.map((column) => (
              <TableHead key={column.key} className={cn("daily-ticket-table__column", column.className)}>
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="daily-ticket-table__body">
          {tickets.map((ticket) => {
            const url = ticketUrl(ticket.id);
            return (
              <TableRow
                key={ticket.id}
                className="daily-ticket-table__row group/row cursor-pointer"
                // The whole row opens the ticket; the link inside handles keyboard, middle-click and copy-link.
                onClick={ticketRowClick(url)}
              >
                {/* Subject on top, id · type · assignee under it, so the subject keeps its width in half-width cards. */}
                <TableCell className="daily-ticket-table__cell daily-ticket-table__cell--ticket w-full max-w-0 py-1.5">
                  <TicketLink variant="stacked" id={ticket.id} subject={ticket.subject} type={ticket.type} assignee={ticket.assignee ?? null} href={url} className="daily-ticket-table__link" />
                </TableCell>
                {columns.map((column) => (
                  <TableCell key={column.key} className={cn("daily-ticket-table__cell whitespace-nowrap", column.className)}>
                    {column.render(ticket)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
