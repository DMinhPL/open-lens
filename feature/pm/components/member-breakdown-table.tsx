"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { MemberTicketsDialog, type MemberTicketsSelection } from "@/feature/pm/components/member-tickets-dialog";
import { CFD_STAGES } from "@/core/domain/cfd-stages";
import {
  breakdownTotals,
  isRemainingTicket,
  orderBreakdownRows,
  remainingCount,
  UNASSIGNED_MEMBER,
  unmappedStatusTickets,
} from "@/core/domain/member-breakdown";
import type { MemberTicketRef, MemberWorkloadStat } from "@/core/domain/types";

interface MemberBreakdownTableProps {
  members: MemberWorkloadStat[];
  loading: boolean;
  asOf?: string;
}

interface CountColumn {
  /** The number shown for a row. */
  count: (member: MemberWorkloadStat) => number;
  /** Semantic class-name suffix, e.g. `member-breakdown-table__cell--tasks`. */
  name: string;
  label: string;
  /** Which of the row's tickets this number counts. */
  matches: (ticket: MemberTicketRef) => boolean;
}

const TYPE_COLUMNS: CountColumn[] = [
  { count: (m) => m.taskCount, name: "tasks", label: "Tasks", matches: (t) => t.typeColumn === "task" },
  { count: (m) => m.bugCount, name: "bugs", label: "Bugs", matches: (t) => t.typeColumn === "bug" },
  { count: (m) => m.feedbackCount, name: "feedback", label: "Feedback", matches: (t) => t.typeColumn === "feedback" },
  { count: (m) => m.otherTypeCount, name: "other", label: "Other", matches: (t) => t.typeColumn === "other" },
];

const STATUS_COLUMNS: CountColumn[] = [
  { count: (m) => m.openCount, name: "open", label: "Open", matches: (t) => t.statusColumn === "open" },
  { count: (m) => m.pendingCount, name: "pending", label: "Pending", matches: (t) => t.statusColumn === "pending" },
  { count: (m) => m.activeCount, name: "active", label: "Active", matches: (t) => t.statusColumn === "active" },
  { count: (m) => m.doneCount, name: "done", label: "Done", matches: (t) => t.statusColumn === "done" },
  { count: (m) => m.cancelledCount, name: "cancelled", label: "Cancelled", matches: (t) => t.statusColumn === "cancelled" },
];

const REMAINING_COLUMN: CountColumn = { count: remainingCount, name: "remaining", label: "Remaining", matches: isRemainingTicket };
const OVERDUE_COLUMN: CountColumn = { count: (m) => m.overdueCount, name: "overdue", label: "Overdue", matches: (t) => t.overdue };
const TOTAL_COLUMN: CountColumn = { count: (m) => m.totalCount, name: "total", label: "All tickets", matches: () => true };

const statusNames = (key: string) => CFD_STAGES.find((stage) => stage.key === key)?.statuses.join(", ") ?? "";

/** The first column of each header group gets a divider on its left. */
const GROUP_START_COLUMNS = new Set([TYPE_COLUMNS[0], STATUS_COLUMNS[0]]);

interface CountButtonProps {
  member: MemberWorkloadStat;
  column: CountColumn;
  onSelect: (selection: MemberTicketsSelection) => void;
  children?: ReactNode;
}

/** A count that opens the list of tickets behind it. Zero stays plain text. */
function CountButton({ member, column, onSelect, children }: CountButtonProps) {
  const value = column.count(member);
  if (value === 0) {
    return <span className="member-breakdown-table__count member-breakdown-table__count--empty text-muted-foreground">0</span>;
  }

  return (
    <button
      type="button"
      className={`member-breakdown-table__count member-breakdown-table__count--${column.name} cursor-pointer rounded underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring`}
      aria-label={`Show ${value} ${column.label.toLowerCase()} tickets for ${member.memberName}`}
      onClick={() =>
        onSelect({
          memberName: member.memberName,
          columnLabel: column.label,
          tickets: member.tickets.filter(column.matches),
        })
      }
    >
      {children ?? value}
    </button>
  );
}

// Member + type columns + status columns + Remaining + Overdue + Total.
const COLUMN_COUNT = 1 + TYPE_COLUMNS.length + STATUS_COLUMNS.length + 3;

interface BreakdownRowProps {
  member: MemberWorkloadStat;
  variant: "member" | "unassigned" | "totals";
  onSelect: (selection: MemberTicketsSelection) => void;
}

/** One table row: a member, the Unassigned bucket, or the totals row. Every non-zero number drills down. */
function BreakdownRow({ member, variant, onSelect }: BreakdownRowProps) {
  const label =
    variant === "totals" ? (
      <span className="member-breakdown-table__totals-label">Total</span>
    ) : (
      <Link
        href={`/pm/members/${encodeURIComponent(member.memberName)}`}
        className={`member-breakdown-table__member-link hover:underline ${variant === "unassigned" ? "italic text-muted-foreground" : ""}`}
      >
        {member.memberName}
      </Link>
    );
  return (
    <TableRow
      className={`member-breakdown-table__row member-breakdown-table__row--${variant} ${variant === "unassigned" ? "bg-muted/30" : ""} ${variant === "totals" ? "font-semibold" : ""}`}
    >
      <TableCell className="member-breakdown-table__cell member-breakdown-table__cell--member font-medium">{label}</TableCell>
      {[...TYPE_COLUMNS, ...STATUS_COLUMNS].map((column) => (
        <TableCell
          key={column.name}
          className={`member-breakdown-table__cell member-breakdown-table__cell--${column.name} text-right font-number ${variant === "totals" ? "" : "text-muted-foreground"} ${GROUP_START_COLUMNS.has(column) ? "border-l" : ""}`}
        >
          <CountButton member={member} column={column} onSelect={onSelect} />
        </TableCell>
      ))}
      <TableCell className="member-breakdown-table__cell member-breakdown-table__cell--remaining border-l text-right font-number">
        <CountButton member={member} column={REMAINING_COLUMN} onSelect={onSelect} />
      </TableCell>
      <TableCell className="member-breakdown-table__cell member-breakdown-table__cell--overdue text-right font-number">
        <CountButton member={member} column={OVERDUE_COLUMN} onSelect={onSelect}>
          <Badge
            variant="secondary"
            className="member-breakdown-table__overdue-badge border-transparent bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
          >
            {member.overdueCount}
          </Badge>
        </CountButton>
      </TableCell>
      <TableCell className="member-breakdown-table__cell member-breakdown-table__cell--total text-right font-number font-medium">
        <CountButton member={member} column={TOTAL_COLUMN} onSelect={onSelect} />
      </TableCell>
    </TableRow>
  );
}

/**
 * Per-member rollup of a project's work packages — the Project Manager mode's equivalent of the
 * single-user Dashboard's "recent tickets" table, but one row per team member instead of one
 * row per ticket. The type columns and the status columns each add up to Total.
 */
export function MemberBreakdownTable({ members, loading, asOf }: MemberBreakdownTableProps) {
  const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);
  const rows = orderBreakdownRows(members);
  const totals = breakdownTotals(members);
  const unmapped = unmappedStatusTickets(members);
  const unmappedNames = [...new Set(unmapped.map((ticket) => ticket.status))].sort();

  return (
    <div className="member-breakdown-table rounded-lg border">
      <div className="member-breakdown-table__header flex items-center gap-2 border-b px-4 py-3">
        <h2 className="member-breakdown-table__title text-sm font-medium">Team breakdown</h2>
        {asOf ? <span className="member-breakdown-table__as-of text-xs text-muted-foreground">As of {new Date(asOf).toLocaleString()}</span> : null}
        <ChartHelpDialog
          title="Team breakdown"
          description="Every ticket in the project, counted once by type and once by status."
        >
          <ul className="member-breakdown-table__help list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li className="member-breakdown-table__help-item">By type: Tasks + Bugs + Other (User Story, Epic, …) = Total.</li>
            <li className="member-breakdown-table__help-item">By status: Open + Pending + Active + Done + Cancelled = Total.</li>
            <li className="member-breakdown-table__help-item">
              Remaining: Open + Pending + Active, the work not yet finished or dropped.
            </li>
            <li className="member-breakdown-table__help-item">
              Open: not started (Open, New), including User Stories still in specification (In Specification,
              Specified, Ready). The &quot;Open tickets&quot; card counts the status Open only.
            </li>
            <li className="member-breakdown-table__help-item">
              Active: in progress ({statusNames("inProgress")}), in QC ({statusNames("qc")}), or, for User
              Stories, in acceptance and release (Ready to Demo, Deployed Demo, Ready to SAT, Done SAT, Deploying,
              Ready to Live).
            </li>
            <li className="member-breakdown-table__help-item">
              Done: Developed, Done, Confirmed, Closed or Deployed Live. Cancelled: Cancelled or Rejected.
            </li>
            <li className="member-breakdown-table__help-item">
              Overdue: past its Release Dev Date (or due date when that is empty) while development is not yet
              finished, so only Open, Pending or In Progress tickets.
            </li>
            <li className="member-breakdown-table__help-item">
              Unassigned is listed last; the Total row adds up every row, Unassigned included.
            </li>
            <li className="member-breakdown-table__help-item">
              A status that is in none of these lists is placed by OpenProject&apos;s closed flag (Done if closed,
              otherwise Active) and is reported below the table as unmapped.
            </li>
            <li className="member-breakdown-table__help-item">Select any number to list the tickets it counts.</li>
          </ul>
        </ChartHelpDialog>
      </div>
      {loading ? (
        <div className="member-breakdown-table__loading space-y-2 p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="member-breakdown-table__skeleton h-10 w-full" />
          ))}
        </div>
      ) : (
        <Table className="member-breakdown-table__table">
          <TableHeader className="member-breakdown-table__head">
            <TableRow className="member-breakdown-table__group-row">
              <TableHead className="member-breakdown-table__group member-breakdown-table__group--member" />
              <TableHead
                colSpan={TYPE_COLUMNS.length}
                className="member-breakdown-table__group member-breakdown-table__group--type border-l text-center"
              >
                By type
              </TableHead>
              <TableHead
                colSpan={STATUS_COLUMNS.length}
                className="member-breakdown-table__group member-breakdown-table__group--status border-l text-center"
              >
                By status
              </TableHead>
              <TableHead
                colSpan={3}
                className="member-breakdown-table__group member-breakdown-table__group--summary border-l"
              />
            </TableRow>
            <TableRow className="member-breakdown-table__column-row">
              <TableHead className="member-breakdown-table__column member-breakdown-table__column--member">
                Member
              </TableHead>
              {[...TYPE_COLUMNS, ...STATUS_COLUMNS].map((column) => (
                <TableHead
                  key={column.name}
                  className={`member-breakdown-table__column member-breakdown-table__column--${column.name} text-right ${GROUP_START_COLUMNS.has(column) ? "border-l" : ""}`}
                >
                  {column.label}
                </TableHead>
              ))}
              <TableHead className="member-breakdown-table__column member-breakdown-table__column--remaining border-l text-right">
                Remaining
              </TableHead>
              <TableHead className="member-breakdown-table__column member-breakdown-table__column--overdue text-right">
                Overdue
              </TableHead>
              <TableHead className="member-breakdown-table__column member-breakdown-table__column--total text-right">
                Total
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="member-breakdown-table__body">
            {members.length === 0 ? (
              <TableRow className="member-breakdown-table__row member-breakdown-table__row--empty">
                <TableCell
                  colSpan={COLUMN_COUNT}
                  className="member-breakdown-table__empty text-center text-muted-foreground"
                >
                  No work packages found for this project.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((member) => (
                <BreakdownRow
                  key={`${member.memberId}-${member.memberName}`}
                  member={member}
                  variant={member.memberName === UNASSIGNED_MEMBER ? "unassigned" : "member"}
                  onSelect={setSelection}
                />
              ))
            )}
          </TableBody>
          {members.length > 0 ? (
            <TableFooter className="member-breakdown-table__foot">
              <BreakdownRow member={totals} variant="totals" onSelect={setSelection} />
            </TableFooter>
          ) : null}
        </Table>
      )}
      {!loading && unmapped.length > 0 ? (
        <p className="member-breakdown-table__unmapped border-t px-4 py-2 text-xs text-amber-700 dark:text-amber-400">
          <button
            type="button"
            className="member-breakdown-table__unmapped-count cursor-pointer font-semibold underline-offset-2 hover:underline"
            onClick={() => setSelection({ memberName: "All members", columnLabel: "Unmapped status", tickets: unmapped })}
          >
            {unmapped.length} {unmapped.length === 1 ? "ticket has" : "tickets have"} an unmapped status
          </button>{" "}
          ({unmappedNames.join(", ")}): placed by OpenProject&apos;s closed flag until the status is added to a mapping.
        </p>
      ) : null}
      <MemberTicketsDialog selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
