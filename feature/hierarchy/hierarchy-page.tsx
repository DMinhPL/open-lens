"use client";

import { useMemo } from "react";
import { useFilters } from "@/core/filters-context";
import { TicketFlow } from "@/feature/hierarchy/components/ticket-flow";
import { Skeleton } from "@/components/ui/skeleton";
import { GitBranch } from "lucide-react";
import { matchesProject } from "@/core/domain/work-package-filters";
import { isWithinDateRange } from "@/core/domain/date-range";
import { getWorkPackageUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";

export default function HierarchyPage() {
  const { allWorkPackages, loading, error, project, dateRange } = useFilters();
  const { settings } = useOpSettings();

  const filtered = useMemo(
    () =>
      allWorkPackages
        .filter((workPackage) => matchesProject(workPackage, project))
        .filter((workPackage) => isWithinDateRange(workPackage.createdAt, dateRange)),
    [allWorkPackages, project, dateRange],
  );



  function navigateToTicket(ticketId: number) {
    window.open(getWorkPackageUrl(settings?.instanceUrl, ticketId), "_blank", "noopener,noreferrer");
  }

  if (error) {
    return <p className="hierarchy-page__error text-sm text-destructive">Failed to load data: {error}</p>;
  }

  return (
    <div className="hierarchy-page flex flex-col gap-4">
      <div className="hierarchy-page__panel rounded-lg border">
        <div className="hierarchy-page__header flex items-center gap-2 border-b px-4 py-3">
          <GitBranch className="hierarchy-page__icon size-4 text-muted-foreground" />
          <h2 className="hierarchy-page__title text-sm font-medium">Ticket hierarchy</h2>
          {!loading && (
            <span className="hierarchy-page__count ml-auto text-sm text-muted-foreground">
              {filtered.length} ticket{filtered.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        {loading ? (
          <div className="hierarchy-page__loading p-4">
            <Skeleton className="hierarchy-page__skeleton h-[70vh] w-full" />
          </div>
        ) : (
          <TicketFlow workPackages={filtered} onSelect={navigateToTicket} />
        )}
      </div>
    </div>
  );
}
