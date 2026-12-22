"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import type { MemberTicketRef, TaskBugWorkloadEntry } from "@/core/domain/types";

export interface MemberTicketsSelection {
  memberName: string;
  columnLabel: string;
  tickets: MemberTicketRef[];
}

/** Dialog contents for a clicked workload bar segment, e.g. "Duy Tran Khanh · Unfinished bugs (22)". */
export function workloadSegmentSelection(
  entry: TaskBugWorkloadEntry,
  segment: "task" | "bug",
): MemberTicketsSelection {
  return {
    memberName: entry.key,
    columnLabel: segment === "task" ? "Unfinished tasks" : "Unfinished bugs",
    tickets: (entry.tickets ?? []).filter((ticket) => ticket.typeColumn === segment),
  };
}

export const WORKLOAD_DIALOG_DESCRIPTION =
  "Unfinished development work (Open, Pending or In Progress). Select a ticket number or subject to open it in OpenProject.";

interface MemberTicketsDialogProps {
  selection: MemberTicketsSelection | null;
  onClose: () => void;
  /** Text under the title; defaults to the Team breakdown wording. */
  description?: string;
}

/** Lists the tickets behind one Team breakdown number or workload bar, each linking to OpenProject. */
export function MemberTicketsDialog({
  selection,
  onClose,
  description = "Tickets counted in this cell. Select a ticket number or subject to open it in OpenProject.",
}: MemberTicketsDialogProps) {
  const { settings } = useOpSettings();
  const tickets = selection?.tickets ?? [];

  return (
    <Dialog open={selection !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      {/* The dialog itself never scrolls, so its header and close button stay put; only the table area scrolls. */}
      <DialogContent className="member-tickets-dialog flex max-h-[calc(100vh-8rem)] flex-col overflow-hidden sm:max-w-3xl">
        <DialogHeader className="member-tickets-dialog__header shrink-0 pr-8">
          <DialogTitle className="member-tickets-dialog__title">
            {selection?.memberName} · {selection?.columnLabel} ({tickets.length})
          </DialogTitle>
          <DialogDescription className="member-tickets-dialog__description">{description}</DialogDescription>
        </DialogHeader>
        {/* Scrolls both ways. The Table's own container is set to overflow-visible so the column headings can stick to the top of this area. */}
        <div className="member-tickets-dialog__scroll-area min-h-0 flex-1 overflow-auto *:data-[slot=table-container]:overflow-visible">
          <Table className="member-tickets-dialog__table">
            <TableHeader className="member-tickets-dialog__head sticky top-0 z-10 bg-popover">
              <TableRow className="member-tickets-dialog__column-row">
                <TableHead className="member-tickets-dialog__column member-tickets-dialog__column--id">#</TableHead>
                <TableHead className="member-tickets-dialog__column member-tickets-dialog__column--subject">Subject</TableHead>
                <TableHead className="member-tickets-dialog__column member-tickets-dialog__column--type">Type</TableHead>
                <TableHead className="member-tickets-dialog__column member-tickets-dialog__column--status">Status</TableHead>
                <TableHead className="member-tickets-dialog__column member-tickets-dialog__column--deadline">Deadline</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="member-tickets-dialog__body">
              {tickets.map((ticket) => {
                const url = getWorkPackageUrl(settings?.instanceUrl, ticket.id);
                return (
                  <TableRow
                    key={ticket.id}
                    className={
                      ticket.overdue
                        ? "member-tickets-dialog__row member-tickets-dialog__row--overdue bg-red-50 dark:bg-red-950/40"
                        : "member-tickets-dialog__row"
                    }
                  >
                    <TableCell className="member-tickets-dialog__cell member-tickets-dialog__cell--id whitespace-nowrap">
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="member-tickets-dialog__link member-tickets-dialog__link--id text-primary hover:underline"
                      >
                        #{ticket.id}
                      </a>
                    </TableCell>
                    <TableCell
                      className="member-tickets-dialog__cell member-tickets-dialog__cell--subject max-w-xs truncate"
                      title={ticket.subject}
                    >
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="member-tickets-dialog__link member-tickets-dialog__link--subject hover:underline"
                      >
                        {ticket.subject || "(no subject)"}
                      </a>
                    </TableCell>
                    <TableCell className="member-tickets-dialog__cell member-tickets-dialog__cell--type whitespace-nowrap text-muted-foreground">
                      {ticket.type}
                    </TableCell>
                    <TableCell className="member-tickets-dialog__cell member-tickets-dialog__cell--status whitespace-nowrap text-muted-foreground">
                      {ticket.status}
                    </TableCell>
                    <TableCell className="member-tickets-dialog__cell member-tickets-dialog__cell--deadline whitespace-nowrap">
                      {ticket.deadline ?? (
                        <span className="member-tickets-dialog__no-deadline text-muted-foreground">—</span>
                      )}
                      {ticket.overdue ? (
                        <span className="member-tickets-dialog__overdue-label ml-2 text-xs font-medium text-red-700 dark:text-red-300">
                          Overdue
                        </span>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
