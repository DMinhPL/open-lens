"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ChartHelpDialog } from "@/components/dashboard/chart-help-dialog";
import { MemberTicketsDialog, type MemberTicketsSelection } from "@/feature/pm/components/member-tickets-dialog";
import type { MemberTicketRef, MemberWorkloadStat } from "@/core/domain/types";

interface MemberBreakdownTableProps {
  members: MemberWorkloadStat[];
  loading: boolean;
  asOf?: string;
}

type CountKey = {
  [K in keyof MemberWorkloadStat]: MemberWorkloadStat[K] extends number ? K : never;
}[keyof MemberWorkloadStat];

interface CountColumn {
  key: CountKey;
  /** Semantic class-name suffix, e.g. `member-breakdown-table__cell--tasks`. */
  name: string;
  label: string;
  /** Which of the row's tickets this number counts. */
  matches: (ticket: MemberTicketRef) => boolean;
}

const TYPE_COLUMNS: CountColumn[] = [
  { key: "taskCount", name: "tasks", label: "Tasks", matches: (t) => t.typeColumn === "task" },
  { key: "bugCount", name: "bugs", label: "Bugs", matches: (t) => t.typeColumn === "bug" },
  { key: "otherTypeCount", name: "other", label: "Other", matches: (t) => t.typeColumn === "other" },
];

const STATUS_COLUMNS: CountColumn[] = [
  { key: "openCount", name: "open", label: "Open", matches: (t) => t.statusColumn === "open" },
  { key: "pendingCount", name: "pending", label: "Pending", matches: (t) => t.statusColumn === "pending" },
  { key: "activeCount", name: "active", label: "Active", matches: (t) => t.statusColumn === "active" },
  { key: "doneCount", name: "done", label: "Done", matches: (t) => t.statusColumn === "done" },
  { key: "cancelledCount", name: "cancelled", label: "Cancelled", matches: (t) => t.statusColumn === "cancelled" },
];

const OVERDUE_COLUMN: CountColumn = { key: "overdueCount", name: "overdue", label: "Overdue", matches: (t) => t.overdue };
const TOTAL_COLUMN: CountColumn = { key: "totalCount", name: "total", label: "All tickets", matches: () => true };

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
  const value = member[column.key];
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

// Member + type columns + status columns + Overdue + Total.
const COLUMN_COUNT = 1 + TYPE_COLUMNS.length + STATUS_COLUMNS.length + 2;

/**
 * Per-member rollup of a project's work packages — the Project Manager mode's equivalent of the
 * single-user Dashboard's "recent tickets" table, but one row per team member instead of one
 * row per ticket. The type columns and the status columns each add up to Total.
 */
export function MemberBreakdownTable({ members, loading, asOf }: MemberBreakdownTableProps) {
  const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);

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
              Open: not started (Open, New), including User Stories still in specification (In Specification,
              Specified, Ready). The &quot;Open tickets&quot; card counts the status Open only.
            </li>
            <li className="member-breakdown-table__help-item">
              Active: in progress, in QC (Resolved, In Reviewed), or in acceptance and release.
            </li>
            <li className="member-breakdown-table__help-item">
              Done: Developed, Done, Confirmed, Closed or Deployed Live. Cancelled: Cancelled or Rejected.
            </li>
            <li className="member-breakdown-table__help-item">
              Overdue: past its Release Dev Date (or due date when that is empty) while development is not yet
              finished, so only Open, Pending or In Progress tickets.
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
                colSpan={2}
                className="member-breakdown-table__group member-breakdown-table__group--summary border-l"
              />
            </TableRow>
            <TableRow className="member-breakdown-table__column-row">
              <TableHead className="member-breakdown-table__column member-breakdown-table__column--member">
                Member
              </TableHead>
              {[...TYPE_COLUMNS, ...STATUS_COLUMNS].map((column) => (
                <TableHead
                  key={column.key}
                  className={`member-breakdown-table__column member-breakdown-table__column--${column.name} text-right ${GROUP_START_COLUMNS.has(column) ? "border-l" : ""}`}
                >
                  {column.label}
                </TableHead>
              ))}
              <TableHead className="member-breakdown-table__column member-breakdown-table__column--overdue border-l text-right">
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
              members.map((member) => (
                <TableRow key={`${member.memberId}-${member.memberName}`} className="member-breakdown-table__row">
                  <TableCell className="member-breakdown-table__cell member-breakdown-table__cell--member font-medium">
                    <Link href={`/pm/members/${encodeURIComponent(member.memberName)}`} className="member-breakdown-table__member-link hover:underline">{member.memberName}</Link>
                  </TableCell>
                  {[...TYPE_COLUMNS, ...STATUS_COLUMNS].map((column) => (
                    <TableCell
                      key={column.key}
                      className={`member-breakdown-table__cell member-breakdown-table__cell--${column.name} text-right text-muted-foreground ${GROUP_START_COLUMNS.has(column) ? "border-l" : ""}`}
                    >
                      <CountButton member={member} column={column} onSelect={setSelection} />
                    </TableCell>
                  ))}
                  <TableCell className="member-breakdown-table__cell member-breakdown-table__cell--overdue border-l text-right">
                    <CountButton member={member} column={OVERDUE_COLUMN} onSelect={setSelection}>
                      <Badge
                        variant="secondary"
                        className="member-breakdown-table__overdue-badge border-transparent bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                      >
                        {member.overdueCount}
                      </Badge>
                    </CountButton>
                  </TableCell>
                  <TableCell className="member-breakdown-table__cell member-breakdown-table__cell--total text-right font-medium">
                    <CountButton member={member} column={TOTAL_COLUMN} onSelect={setSelection} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}
      <MemberTicketsDialog selection={selection} onClose={() => setSelection(null)} />
    </div>
  );
}
