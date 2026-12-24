"use client";

/**
 * Daily Monitor toolbar: step through days (previous / pick a date / next / today) and filter by
 * member. The selected day and member live in the URL (?date=…&assignee=…), so a view can be shared.
 */
import { CalendarDays, ChevronLeft, ChevronRight, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { addLocalDays, formatLocalDate } from "@/core/domain/local-time";
import type { OpenProjectProjectMember } from "@/core/domain/types";
import { cn } from "@/core/utils";

const ALL_MEMBERS = "__all__";

const DAY_FORMATTER = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** yyyy-MM-dd (a local calendar day) as "Wed, 24 Dec 2026". */
export function formatDay(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? date : DAY_FORMATTER.format(parsed);
}

/** The local day `offset` days from `date`. */
export function shiftDay(date: string, offset: number): string {
  return formatLocalDate(addLocalDays(new Date(`${date}T00:00:00+07:00`), offset));
}

export function DailyToolbar({
  date,
  today,
  assignee,
  members,
  onDateChange,
  onAssigneeChange,
}: Readonly<{
  date: string;
  today: string;
  assignee: string | null;
  members: OpenProjectProjectMember[];
  onDateChange: (date: string) => void;
  onAssigneeChange: (assignee: string | null) => void;
}>) {
  const isToday = date === today;
  // Keep a filter from the URL selectable even when that name is not a current project member.
  const names = [...new Set([...members.map((member) => member.name), ...(assignee ? [assignee] : [])])].sort((a, b) => a.localeCompare(b));

  return (
    <div className="daily-toolbar daily-page__toolbar flex flex-wrap items-center gap-2">
      <div className="daily-toolbar__day flex items-center rounded-lg border bg-card p-0.5 shadow-xs">
        <Button variant="ghost" size="icon" className="daily-toolbar__prev daily-page__prev-day size-7" onClick={() => onDateChange(shiftDay(date, -1))} aria-label="Previous day">
          <ChevronLeft className="size-4" />
        </Button>
        <label className="daily-toolbar__date relative flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-muted">
          <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
          <span className="tabular-nums">{formatDay(date)}</span>
          {/* The native picker sits invisibly over the label, so selecting the date opens it. */}
          <input
            type="date"
            value={date}
            max={today}
            onChange={(event) => event.target.value && onDateChange(event.target.value)}
            aria-label="Pick a day"
            className="daily-toolbar__date-input absolute inset-0 cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer"
          />
        </label>
        <Button
          variant="ghost"
          size="icon"
          className="daily-toolbar__next daily-page__next-day size-7"
          onClick={() => onDateChange(shiftDay(date, 1))}
          disabled={date >= today}
          aria-label="Next day"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
      <Button variant="outline" size="sm" className={cn("daily-toolbar__today daily-page__today", isToday && "invisible")} onClick={() => onDateChange(today)}>
        Today
      </Button>
      <SearchableSelect
        size="sm"
        className="daily-toolbar__member daily-page__member-filter ml-auto min-w-48"
        aria-label="Filter by member"
        icon={<UserRound className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
        value={assignee ?? ALL_MEMBERS}
        onValueChange={(value) => onAssigneeChange(value === ALL_MEMBERS ? null : value)}
        options={[{ value: ALL_MEMBERS, label: "All members" }, ...names.map((name) => ({ value: name, label: name }))]}
        placeholder="All members"
        searchPlaceholder="Search members…"
        emptyText="No members found."
      />
    </div>
  );
}
