"use client";

import { Suspense, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFilters } from "@/core/filters-context";
import { useDebouncedCallback } from "@/core/hooks/use-debounced-callback";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { apiFetch } from "@/core/api/http";
import { useAppSelector } from "@/core/store/hooks";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import {
  matchesProject,
  getReleaseDevUrgency,
  getReleaseDevRowClassName,
  getReleaseDevCellClassName,
  getReleaseDevUrgencyLabel,
} from "@/core/domain/work-package-filters";
import { isWithinDateRange } from "@/core/domain/date-range";
import { formatDateDDMMYYYY, cn } from "@/core/utils";
import { getTypeBadgeStyle } from "@/core/colors/type-colors";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WarehouseFloor } from "@/feature/tickets/components/warehouse-floor";
import type { BoxDensity } from "@/feature/tickets/components/package-box";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

type TicketsView = "warehouse" | "table";
const DEFAULT_VIEW: TicketsView = "warehouse";
const DEFAULT_PAGE_SIZE = 20;
/** Wait this long after the last keystroke before the search goes into the URL. */
const SEARCH_DEBOUNCE_MS = 500;

function formatDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatHours(hours?: number) {
  if (hours === undefined) return "—";

  const roundedMinutes = Math.round(hours * 60);
  const wholeHours = Math.floor(roundedMinutes / 60);
  const minutes = roundedMinutes % 60;

  if (wholeHours === 0) return `${minutes}m`;
  if (minutes === 0) return `${wholeHours}h`;
  return `${wholeHours}h ${minutes}m`;
}

// useSearchParams requires a Suspense boundary for static rendering.
export default function TicketsPage() {
  return (
    <Suspense fallback={null}>
      <TicketsContent />
    </Suspense>
  );
}

function TicketsContent() {
  const { allWorkPackages: workPackages, loading, error, project, dateRange, refresh } = useFilters();
  const { settings } = useOpSettings();
  const ticketStatuses = useAppSelector((state) => state.common.statuses) ?? [];
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [statusId, setStatusId] = useState("");
  // Statuses OpenProject's workflow allows for the open ticket: "loading", or null when unavailable.
  const [allowedStatuses, setAllowedStatuses] = useState<{ id: number; name: string }[] | "loading" | null>(null);
  const allowedStatusesRequestRef = useRef(0);
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const progressInputRef = useRef<HTMLInputElement>(null);
  const loggedHoursInputRef = useRef<HTMLInputElement>(null);

  // Filter state lives in the URL query string (?q=&status=&type=&priority=&size=&page=),
  // so views are shareable/bookmarkable and survive reloads.
  const search = searchParams.get("q") ?? "";
  const selectedStatuses = searchParams.getAll("status");
  const selectedTypes = searchParams.getAll("type");
  const priority = searchParams.get("priority") ?? "all";
  const view: TicketsView = searchParams.get("view") === "table" ? "table" : DEFAULT_VIEW;
  const boxDensity: BoxDensity = searchParams.get("boxes") === "labelled" ? "labelled" : "compact";
  const sizeParam = Number(searchParams.get("size"));
  const pageSize = PAGE_SIZE_OPTIONS.includes(sizeParam) ? sizeParam : DEFAULT_PAGE_SIZE;
  const requestedPage = Math.max(1, Math.floor(Number(searchParams.get("page"))) || 1);

  function updateQuery(update: (params: URLSearchParams) => void, { resetPage = true } = {}) {
    const params = new URLSearchParams(searchParams.toString());
    update(params);
    if (resetPage) params.delete("page");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function setSingle(params: URLSearchParams, key: string, value: string, defaultValue: string) {
    if (value === defaultValue) params.delete(key);
    else params.set(key, value);
  }

  function setMulti(params: URLSearchParams, key: string, values: string[]) {
    params.delete(key);
    values.forEach((value) => params.append(key, value));
  }

  const setSearch = (value: string) => updateQuery((p) => setSingle(p, "q", value, ""));

  // The input shows what is typed at once; the URL (and the navigation it triggers) only follows
  // once typing pauses. If ?q= changes from outside (Back, a shared link), the input follows it.
  const [searchDraft, setSearchDraft] = useState(search);
  const [syncedSearch, setSyncedSearch] = useState(search);
  if (search !== syncedSearch) {
    setSyncedSearch(search);
    setSearchDraft(search);
  }
  const commitSearch = useDebouncedCallback(setSearch, SEARCH_DEBOUNCE_MS);

  function handleSearchChange(value: string) {
    setSearchDraft(value);
    commitSearch(value);
  }

  const setPriority = (value: string) => updateQuery((p) => setSingle(p, "priority", value, "all"));

  const setView = (value: TicketsView) =>
    updateQuery((p) => setSingle(p, "view", value, DEFAULT_VIEW), { resetPage: false });

  const setBoxDensity = (value: BoxDensity) =>
    updateQuery((p) => setSingle(p, "boxes", value, "compact"), { resetPage: false });

  const setPageSize = (value: number) =>
    updateQuery((p) => setSingle(p, "size", String(value), String(DEFAULT_PAGE_SIZE)));

  const statuses = useMemo(
    () => Array.from(new Set(workPackages.map((wp) => wp.statusLabel ?? wp.status))).sort(),
    [workPackages],
  );
  const priorities = useMemo(
    () => Array.from(new Set(workPackages.map((wp) => wp.priorityLabel ?? wp.priority))).sort(),
    [workPackages],
  );
  const types = useMemo(
    () => Array.from(new Set(workPackages.map((wp) => wp.type))).sort(),
    [workPackages],
  );

  const filtered = useMemo(() => {
    return workPackages
      .filter((wp) => matchesProject(wp, project))
      .filter((wp) => isWithinDateRange(wp.createdAt, dateRange))
      .filter((wp) =>
        selectedStatuses.length === 0
          ? true
          : selectedStatuses.includes(wp.statusLabel ?? wp.status),
      )
      .filter((wp) => (selectedTypes.length === 0 ? true : selectedTypes.includes(wp.type)))
      .filter((wp) => (priority === "all" ? true : (wp.priorityLabel ?? wp.priority) === priority))
      .filter((wp) => wp.subject.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [workPackages, project, dateRange, search, selectedStatuses, selectedTypes, priority]);

  // Filter changes made here reset the page param; changing the top-bar project (also a URL
  // param, owned by FiltersProvider) or date range only clamps the page to the available range.
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const pageStart = (page - 1) * pageSize;
  const pageRows = filtered.slice(pageStart, pageStart + pageSize);

  function goToPage(nextPage: number) {
    const target = Math.min(Math.max(nextPage, 1), pageCount);
    updateQuery((p) => setSingle(p, "page", String(target), "1"), { resetPage: false });
  }

  function toggleStatus(value: string, checked: boolean) {
    const next = checked
      ? [...selectedStatuses, value]
      : selectedStatuses.filter((status) => status !== value);
    updateQuery((p) => setMulti(p, "status", next));
  }

  function toggleType(value: string, checked: boolean) {
    const next = checked ? [...selectedTypes, value] : selectedTypes.filter((type) => type !== value);
    updateQuery((p) => setMulti(p, "type", next));
  }

  const selectedTicket = workPackages.find((workPackage) => workPackage.id === selectedTicketId) ?? null;

  function openTicket(ticket: (typeof workPackages)[number]) {
    setSelectedTicketId(ticket.id);
    setStatusId(String(ticketStatuses.find((status) => status.name === (ticket.statusLabel ?? ticket.status))?.id ?? ""));
    setStartDate(ticket.startDate ?? "");
    setDueDate(ticket.dueDate ?? "");
    setSaveError(null);
    void loadAllowedStatuses(ticket.id);
  }

  async function loadAllowedStatuses(ticketId: number) {
    const requestId = ++allowedStatusesRequestRef.current;
    setAllowedStatuses("loading");
    try {
      const result = await apiFetch<{ statuses: { id: number; name: string }[] }>(
        `/api/openproject/work-packages/${ticketId}/allowed-statuses`,
      );
      if (requestId === allowedStatusesRequestRef.current) {
        setAllowedStatuses(result.statuses.length > 0 ? result.statuses : null);
      }
    } catch {
      // Without workflow data the dialog falls back to every status; OpenProject still rejects invalid moves.
      if (requestId === allowedStatusesRequestRef.current) setAllowedStatuses(null);
    }
  }

  function handleTicketRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, ticket: (typeof workPackages)[number]) {
    if (event.key !== "Enter" && event.key !== " ") return;

    event.preventDefault();
    openTicket(ticket);
  }

  async function saveTicket() {
    if (!selectedTicket) return;

    const progressValue = Number(progressInputRef.current?.value);
    if (!Number.isInteger(progressValue) || progressValue < 0 || progressValue > 100) {
      setSaveError("Progress must be a whole number from 0 to 100.");
      return;
    }

    const loggedHoursValue = loggedHoursInputRef.current?.value.trim() ?? "";
    const enteredHours = loggedHoursValue === "" ? undefined : Number(loggedHoursValue);
    if (enteredHours !== undefined && (!Number.isFinite(enteredHours) || enteredHours <= 0)) {
      setSaveError("Logged hours must be a positive number.");
      return;
    }

    const currentStatusId = ticketStatuses.find(
      (status) => status.name === (selectedTicket.statusLabel ?? selectedTicket.status),
    )?.id;
    const nextStatusId = Number(statusId);
    const updates: {
      percentageDone?: number;
      statusId?: number;
      loggedHours?: number;
      startDate?: string;
      dueDate?: string;
    } = {};
    if (progressValue !== selectedTicket.percentDone) updates.percentageDone = progressValue;
    if (Number.isSafeInteger(nextStatusId) && nextStatusId > 0 && nextStatusId !== currentStatusId) {
      updates.statusId = nextStatusId;
    }
    if (enteredHours !== undefined) updates.loggedHours = enteredHours;
    if (startDate !== (selectedTicket.startDate ?? "")) updates.startDate = startDate;
    if (dueDate !== (selectedTicket.dueDate ?? "")) updates.dueDate = dueDate;

    if (Object.keys(updates).length === 0) {
      setSelectedTicketId(null);
      return;
    }

    // Only the dialog shows progress; the page keeps its data while the save runs.
    setSaving(true);
    setSaveError(null);
    try {
      const result = await apiFetch<{ ok: boolean; errors?: Record<string, string> }>(`/api/openproject/work-packages/${selectedTicket.id}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });
      const errors = Object.values(result.errors ?? {});
      // Some changes may have been applied even when others failed, so refetch in the background either way.
      void refresh();
      if (errors.length === 0) {
        setSelectedTicketId(null);
        toast.success(`Ticket #${selectedTicket.id} saved`);
      } else {
        const message = errors.join(" ");
        setSaveError(message);
        toast.error(`Some changes to #${selectedTicket.id} were not saved`, { description: message });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save ticket changes.";
      setSaveError(message);
      toast.error(`Could not save ticket #${selectedTicket.id}`, { description: message });
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return <p className="tickets-page__error text-sm text-destructive">Failed to load data: {error}</p>;
  }

  return (
    <div className="tickets-page flex flex-col gap-4">
      <div className="tickets-page__filters flex flex-wrap items-center gap-3">
        <Input
          placeholder="Search tickets…"
          value={searchDraft}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="tickets-page__search max-w-xs"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="tickets-page__project-filter w-40 justify-between gap-1.5 rounded-[min(var(--radius-md),10px)] border-input bg-transparent py-2 pr-2 pl-2.5 text-sm font-normal"
              aria-label="Filter by status"
            >
              <span className="tickets-page__filter-label min-w-0 truncate">
                {selectedStatuses.length === 0
                  ? "All statuses"
                  : selectedStatuses.length === 1
                    ? selectedStatuses[0]
                    : `${selectedStatuses.length} statuses`}
              </span>
              <ChevronDownIcon className="tickets-page__filter-chevron pointer-events-none size-4 shrink-0 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="tickets-page__filter-menu">
            {statuses.map((s) => (
              <DropdownMenuCheckboxItem
                className="tickets-page__filter-option"
                key={s}
                checked={selectedStatuses.includes(s)}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(checked) => toggleStatus(s, checked)}
              >
                {s}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="tickets-page__assignee-filter w-40 justify-between gap-1.5 rounded-[min(var(--radius-md),10px)] border-input bg-transparent py-2 pr-2 pl-2.5 text-sm font-normal"
              aria-label="Filter by type"
            >
              <span className="tickets-page__filter-label min-w-0 truncate">
                {selectedTypes.length === 0
                  ? "All types"
                  : selectedTypes.length === 1
                    ? selectedTypes[0]
                    : `${selectedTypes.length} types`}
              </span>
              <ChevronDownIcon className="tickets-page__filter-chevron pointer-events-none size-4 shrink-0 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="tickets-page__filter-menu">
            {types.map((type) => (
              <DropdownMenuCheckboxItem
                className="tickets-page__filter-option"
                key={type}
                checked={selectedTypes.includes(type)}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(checked) => toggleType(type, checked)}
              >
                {type}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger size="sm" className="tickets-page__type-filter w-40">
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            {priorities.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="tickets-page__count ml-auto text-sm text-muted-foreground">
          {loading ? "Loading…" : `${filtered.length} ticket${filtered.length === 1 ? "" : "s"}`}
        </span>
        <Tabs className="tickets-page__view-tabs" value={view} onValueChange={(value) => setView(value as TicketsView)}>
          <TabsList className="tickets-page__view-list" aria-label="Tickets view">
            <TabsTrigger className="tickets-page__view-tab tickets-page__view-tab--warehouse" value="warehouse">
              Warehouse
            </TabsTrigger>
            <TabsTrigger className="tickets-page__view-tab tickets-page__view-tab--table" value="table">
              Table
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {view === "warehouse" ? (
        loading ? (
          <div className="tickets-page__warehouse-loading flex gap-3 overflow-hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="tickets-page__warehouse-skeleton h-96 w-72 shrink-0 rounded-xl" />
            ))}
          </div>
        ) : (
          <WarehouseFloor
            workPackages={filtered}
            statuses={ticketStatuses}
            density={boxDensity}
            onDensityChange={setBoxDensity}
            onOpen={openTicket}
          />
        )
      ) : (
        <>
          <div className="tickets-page__table rounded-lg border">
            {loading ? (
              <div className="tickets-page__loading space-y-2 p-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="tickets-page__row-skeleton h-10 w-full" />
                ))}
              </div>
            ) : (
              <Table className="tickets-page__ticket-table">
                <TableHeader className="tickets-page__table-head">
                  <TableRow className="tickets-page__header-row">
                    <TableHead className="tickets-page__header-cell w-16 text-right">Order</TableHead>
                    <TableHead className="tickets-page__header-cell">Subject</TableHead>
                    <TableHead className="tickets-page__header-cell">Type</TableHead>
                    <TableHead className="tickets-page__header-cell">Status</TableHead>
                    <TableHead className="tickets-page__header-cell">Created by</TableHead>
                    <TableHead className="tickets-page__header-cell">Created at</TableHead>
                    <TableHead className="tickets-page__header-cell">Priority</TableHead>
                    <TableHead className="tickets-page__header-cell">Project</TableHead>
                    <TableHead className="tickets-page__header-cell">Progress</TableHead>
                    <TableHead className="tickets-page__header-cell">Start date</TableHead>
                    <TableHead className="tickets-page__header-cell">Release Dev</TableHead>
                    <TableHead className="tickets-page__header-cell">Due date</TableHead>
                    <TableHead className="tickets-page__header-cell text-right">Logged time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="tickets-page__table-body">
                  {filtered.length === 0 ? (
                    <TableRow className="tickets-page__empty-row">
                      <TableCell colSpan={13} className="tickets-page__empty-state text-center text-muted-foreground">
                        No tickets assigned to you match the current filters.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pageRows.map((wp, index) => {
                      const releaseDevUrgency = getReleaseDevUrgency(wp);

                      return (
                        <TableRow
                          key={wp.id}
                          role="link"
                          tabIndex={0}
                          aria-label={`View ticket ${wp.subject}${getReleaseDevUrgencyLabel(releaseDevUrgency)}`}
                          className={cn(
                            "tickets-page__row",
                            "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            getReleaseDevRowClassName(releaseDevUrgency),
                          )}
                          onClick={() => openTicket(wp)}
                          onKeyDown={(event) => handleTicketRowKeyDown(event, wp)}
                        >
                          <TableCell className="tickets-page__cell tickets-page__order-cell text-center text-muted-foreground">{pageStart + index + 1}</TableCell>
                          <TableCell className="tickets-page__cell tickets-page__subject-cell max-w-80 font-medium">
                            <span className="tickets-page__subject block truncate" title={wp.subject}>
                              {wp.subject}
                            </span>
                          </TableCell>
                          <TableCell className="tickets-page__cell tickets-page__type-cell">
                            <Badge variant="outline" className={`tickets-page__type-badge ${getTypeBadgeStyle(wp.type)}`}>
                              <span aria-hidden className="tickets-page__type-dot size-1.5 rounded-full bg-current opacity-70" />
                              {wp.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="tickets-page__cell tickets-page__status-cell">
                            <StatusBadge status={wp.statusLabel ?? wp.status} />
                          </TableCell>
                          <TableCell className="tickets-page__cell text-muted-foreground">{wp.author}</TableCell>
                          <TableCell className="tickets-page__cell text-muted-foreground">{formatDateTime(wp.createdAt)}</TableCell>
                          <TableCell className="tickets-page__cell tickets-page__progress-cell">
                            <Badge variant="outline" className="tickets-page__priority-badge">{wp.priorityLabel ?? wp.priority}</Badge>
                          </TableCell>
                          <TableCell className="tickets-page__cell text-muted-foreground">{wp.project}</TableCell>
                          <TableCell className="tickets-page__cell tickets-page__progress-cell">
                            <div className="tickets-page__progress flex min-w-28 items-center gap-2">
                              <div className="tickets-page__progress-track h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                                <div
                                  className="tickets-page__progress-bar h-full rounded-full bg-primary"
                                  style={{ width: `${Math.min(100, Math.max(0, wp.percentDone))}%` }}
                                />
                              </div>
                              <span className="tickets-page__progress-value w-9 text-right text-muted-foreground">{wp.percentDone}%</span>
                            </div>
                          </TableCell>
                          <TableCell className="tickets-page__cell text-muted-foreground">{formatDateDDMMYYYY(wp.startDate)}</TableCell>
                          <TableCell
                            className={cn("tickets-page__cell", "text-muted-foreground", getReleaseDevCellClassName(releaseDevUrgency))}
                          >
                            {formatDateDDMMYYYY(wp.customField25)}
                          </TableCell>
                          <TableCell className="tickets-page__cell text-muted-foreground">{formatDateDDMMYYYY(wp.dueDate)}</TableCell>
                          <TableCell className="tickets-page__cell text-right text-muted-foreground">
                            {formatHours(wp.spentHours)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            )}
          </div>

          {!loading && filtered.length > 0 ? (
            <div className="tickets-page__pagination flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
              <div className="tickets-page__page-size flex items-center gap-2">
                <span>Rows per page</span>
                <Select value={String(pageSize)} onValueChange={(value) => setPageSize(Number(value))}>
                  <SelectTrigger size="sm" className="tickets-page__page-size-trigger w-20" aria-label="Rows per page">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZE_OPTIONS.map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="tickets-page__page-nav flex items-center gap-3">
                <span className="tickets-page__page-range">
                  {pageStart + 1}–{pageStart + pageRows.length} of {filtered.length}
                </span>
                <div className="tickets-page__page-buttons flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="tickets-page__page-prev"
                    aria-label="Previous page"
                    disabled={page <= 1}
                    onClick={() => goToPage(page - 1)}
                  >
                    <ChevronLeftIcon />
                  </Button>
                  <span className="tickets-page__page-indicator min-w-20 text-center">
                    Page {page} of {pageCount}
                  </span>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="tickets-page__page-next"
                    aria-label="Next page"
                    disabled={page >= pageCount}
                    onClick={() => goToPage(page + 1)}
                  >
                    <ChevronRightIcon />
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </>
      )}

      <Dialog
        open={selectedTicket !== null}
        // Stay open while a save is running, so its result always has somewhere to show.
        onOpenChange={(open) => !open && !saving && setSelectedTicketId(null)}
      >
        <DialogContent className="tickets-page__ticket-dialog max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-xl">
          {selectedTicket && (
            <>
              <DialogHeader className="tickets-page__ticket-dialog-header pr-8">
                <DialogTitle className="tickets-page__ticket-dialog-title">{selectedTicket.subject}</DialogTitle>
                <DialogDescription className="tickets-page__ticket-dialog-description">
                  #{selectedTicket.id} · {selectedTicket.type} · {selectedTicket.statusLabel ?? selectedTicket.status}
                </DialogDescription>
              </DialogHeader>

              {/* A disabled fieldset locks every field and the status picker while the save runs. */}
              <fieldset disabled={saving} className="tickets-page__ticket-fieldset contents">
                <dl
                  aria-busy={saving}
                  className="tickets-page__ticket-details grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Project</dt>
                    <dd className="tickets-page__ticket-field-value">{selectedTicket.project}</dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Status</dt>
                    <dd className="tickets-page__ticket-field-value">
                      <Select
                        value={
                          statusId ||
                          String(ticketStatuses.find((status) => status.name === (selectedTicket.statusLabel ?? selectedTicket.status))?.id ?? "")
                        }
                        onValueChange={setStatusId}
                        disabled={allowedStatuses === "loading"}
                      >
                        <SelectTrigger size="sm" className="tickets-page__ticket-status-trigger" aria-label="Ticket status">
                          <SelectValue placeholder={selectedTicket.statusLabel ?? selectedTicket.status} />
                        </SelectTrigger>
                        <SelectContent>
                          {(Array.isArray(allowedStatuses) ? allowedStatuses : ticketStatuses).map((status) => (
                            <SelectItem key={status.id} value={String(status.id)}>
                              {status.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Assignee</dt>
                    <dd className="tickets-page__ticket-field-value">{selectedTicket.assignee || "Unassigned"}</dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Created by</dt>
                    <dd className="tickets-page__ticket-field-value">{selectedTicket.author}</dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Created at</dt>
                    <dd className="tickets-page__ticket-field-value">{formatDateTime(selectedTicket.createdAt)}</dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Last updated</dt>
                    <dd className="tickets-page__ticket-field-value">{formatDateTime(selectedTicket.updatedAt)}</dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Progress (%)</dt>
                    <dd className="tickets-page__ticket-field-value">
                      <Input
                        aria-label="Ticket progress percent"
                        className="tickets-page__ticket-input h-8"
                        defaultValue={selectedTicket.percentDone}
                        max={100}
                        min={0}
                        ref={progressInputRef}
                        type="number"
                      />
                    </dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Log time (hours)</dt>
                    <dd className="tickets-page__ticket-field-value">
                      <Input
                        aria-label="Hours to log"
                        className="tickets-page__ticket-input h-8"
                        defaultValue=""
                        min={0}
                        placeholder={`Current total: ${formatHours(selectedTicket.spentHours)}`}
                        ref={loggedHoursInputRef}
                        step="0.25"
                        type="number"
                      />
                    </dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Start date</dt>
                    <dd className="tickets-page__ticket-field-value">
                      <Input
                        aria-label="Ticket start date"
                        className="tickets-page__ticket-input h-8"
                        onChange={(event) => setStartDate(event.target.value)}
                        type="date"
                        value={startDate}
                      />
                    </dd>
                  </div>
                  <div className="tickets-page__ticket-field">
                    <dt className="tickets-page__ticket-field-label text-muted-foreground">Due date</dt>
                    <dd className="tickets-page__ticket-field-value">
                      <Input
                        aria-label="Ticket due date"
                        className="tickets-page__ticket-input h-8"
                        onChange={(event) => setDueDate(event.target.value)}
                        type="date"
                        value={dueDate}
                      />
                    </dd>
                  </div>
                </dl>
              </fieldset>

              <p className="tickets-page__ticket-hint text-xs text-muted-foreground">Logging time adds hours to the ticket&apos;s current total.</p>
              {saveError ? (
                <p role="alert" className="tickets-page__ticket-save-error text-sm text-destructive">
                  {saveError}
                </p>
              ) : null}

              <div className="tickets-page__ticket-actions flex flex-wrap gap-2">
                <Button className="tickets-page__ticket-save" disabled={saving} onClick={saveTicket}>
                  {saving && <Loader2Icon className="tickets-page__ticket-save-spinner animate-spin" aria-hidden />}
                  {saving ? "Saving…" : "Save changes"}
                </Button>
                <Button asChild className="tickets-page__ticket-open-link" variant="outline">
                  <a href={getWorkPackageUrl(settings?.instanceUrl, selectedTicket.id)} target="_blank" rel="noopener noreferrer">
                    Open in OpenProject
                  </a>
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
