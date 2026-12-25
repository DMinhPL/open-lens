"use client";

/**
 * Projects (`/projects`): every OpenProject project the user belongs to, as cards with the user's
 * own ticket counts. A card can switch the whole app to that project ("Work on this project"),
 * become the default project (same setting as Settings → Default project), or open in OpenProject.
 */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Archive, FolderKanban, ListTodo, RotateCw, SearchIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { DEFAULT_PROJECT_KEY, useFilters } from "@/core/filters-context";
import { useMode } from "@/core/mode-context";
import { getProjectUrl } from "@/core/openproject/openproject-links";
import { useOpSettings } from "@/core/openproject/use-op-settings";
import { useAppDispatch, useAppSelector } from "@/core/store/hooks";
import { fetchUserProjects } from "@/core/store/userSlice";
import { cn } from "@/core/utils";
import { GROUP_META, ProjectCard } from "./project-card";
import { computeProjectTicketStats, emptyProjectTicketStats, normalizeSearch, UNFINISHED_GROUPS } from "./project-stats";

type StateFilter = "active" | "archived" | "all";
type SortKey = "name" | "workload" | "overdue";

const SORT_LABELS: Record<SortKey, string> = { name: "Name", workload: "My unfinished", overdue: "Overdue" };

function SummaryTile({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: Readonly<{ icon: typeof FolderKanban; label: string; value: number | null; hint: string; tone?: "danger" }>) {
  return (
    <Card className="projects-page__tile gap-0 py-3">
      <CardContent className="projects-page__tile-content flex items-center gap-3 px-4">
        <div
          className={cn(
            "projects-page__tile-icon flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground",
            tone === "danger" && value ? "bg-destructive/10 text-destructive" : undefined,
          )}
        >
          <Icon className="size-4" />
        </div>
        <div className="projects-page__tile-text min-w-0">
          <div className="projects-page__tile-value text-2xl font-semibold tabular-nums font-number leading-none">{value ?? "—"}</div>
          <div className="projects-page__tile-label mt-1 text-xs text-muted-foreground">
            {label} <span className="projects-page__tile-hint hidden sm:inline">· {hint}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: Readonly<{ value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }>) {
  return (
    <div role="radiogroup" aria-label={label} className="projects-page__segmented inline-flex rounded-lg border bg-muted/40 p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "projects-page__segmented-option rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground",
            value === option.value && "bg-background text-foreground shadow-sm",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function ProjectsPage() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const { mode } = useMode();
  const { settings } = useOpSettings();
  const { projects, projectsStatus, projectsError, info } = useAppSelector((state) => state.user);
  const statuses = useAppSelector((state) => state.common.statuses);
  const { allWorkPackages, loading: ticketsLoading, error: ticketsError, project: currentProject, setProject } = useFilters();

  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("active");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [defaultProject, setDefaultProject] = useState<string | null>(null);

  useEffect(() => {
    // Browser-only storage, read after mount (this page also renders on the server).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only storage post-mount
    setDefaultProject(window.localStorage.getItem(DEFAULT_PROJECT_KEY));
  }, []);

  const allProjects = useMemo(() => projects ?? [], [projects]);
  const statsReady = !ticketsLoading && !ticketsError;
  const statsById = useMemo(
    () => computeProjectTicketStats(allWorkPackages, allProjects, statuses),
    [allWorkPackages, allProjects, statuses],
  );
  const statsOf = (id: number) => statsById.get(id) ?? emptyProjectTicketStats();

  const activeCount = allProjects.filter((project) => project.active).length;
  const archivedCount = allProjects.length - activeCount;
  const totals = useMemo(() => {
    let unfinished = 0, overdue = 0, withWork = 0;
    for (const stats of statsById.values()) {
      unfinished += stats.unfinished;
      overdue += stats.overdue;
      if (stats.unfinished > 0) withWork += 1;
    }
    return { unfinished, overdue, withWork };
  }, [statsById]);

  const visibleProjects = useMemo(() => {
    const needle = normalizeSearch(query.trim());
    const stats = (id: number) => statsById.get(id) ?? emptyProjectTicketStats();
    return allProjects
      .filter((project) => (stateFilter === "all" ? true : stateFilter === "active" ? project.active : !project.active))
      .filter((project) => !needle || normalizeSearch(project.name).includes(needle) || normalizeSearch(project.identifier).includes(needle))
      .toSorted((a, b) => {
        if (sortKey === "workload") return stats(b.id).unfinished - stats(a.id).unfinished || a.name.localeCompare(b.name);
        if (sortKey === "overdue") return stats(b.id).overdue - stats(a.id).overdue || stats(b.id).unfinished - stats(a.id).unfinished || a.name.localeCompare(b.name);
        return a.name.localeCompare(b.name);
      });
  }, [allProjects, stateFilter, query, sortKey, statsById]);

  function openProject(id: number) {
    setProject(String(id));
    router.push(`${mode === "manager" ? "/pm" : "/dashboard"}?project=${id}`);
  }

  function toggleDefault(id: number) {
    const next = defaultProject === String(id) ? "all" : String(id);
    window.localStorage.setItem(DEFAULT_PROJECT_KEY, next);
    setDefaultProject(next);
  }

  const retry = () => {
    if (info?.id !== undefined) void dispatch(fetchUserProjects(info.id));
  };

  return (
    <div className="projects-page flex flex-col gap-4">
      <header className="projects-page__header flex flex-col gap-1">
        <h1 className="projects-page__title text-lg font-semibold">Projects</h1>
        <p className="projects-page__description text-sm text-muted-foreground">
          The OpenProject projects you belong to, with your own tickets in each. Choose <strong className="font-medium text-foreground">Work on this project</strong> to
          switch every page to it, or the star to open it by default.
        </p>
      </header>

      <section className="projects-page__summary grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Summary">
        <SummaryTile icon={FolderKanban} label="Active projects" value={projectsStatus === "succeeded" ? activeCount : null} hint="you are a member" />
        <SummaryTile icon={Archive} label="Archived" value={projectsStatus === "succeeded" ? archivedCount : null} hint="read-only in OpenProject" />
        <SummaryTile icon={ListTodo} label="My unfinished" value={statsReady ? totals.unfinished : null} hint={`across ${totals.withWork} project${totals.withWork === 1 ? "" : "s"}`} />
        <SummaryTile icon={AlertTriangle} label="My overdue" value={statsReady ? totals.overdue : null} hint="development past deadline" tone="danger" />
      </section>

      <section className="projects-page__toolbar flex flex-wrap items-center gap-2" aria-label="Filters">
        <div className="projects-page__search relative min-w-56 flex-1 sm:max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setQuery("");
            }}
            placeholder="Search by name or identifier…"
            aria-label="Search projects"
            className="projects-page__search-input pr-8 pl-8"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="projects-page__search-clear absolute top-1/2 right-2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Segmented
          label="Project state"
          value={stateFilter}
          onChange={setStateFilter}
          options={[
            { value: "active", label: `Active (${activeCount})` },
            { value: "archived", label: `Archived (${archivedCount})` },
            { value: "all", label: `All (${allProjects.length})` },
          ]}
        />
        <div className="projects-page__sort ml-auto flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Sort</span>
          <Segmented
            label="Sort projects by"
            value={sortKey}
            onChange={setSortKey}
            options={(Object.keys(SORT_LABELS) as SortKey[]).map((key) => ({ value: key, label: SORT_LABELS[key] }))}
          />
        </div>
      </section>

      <div className="projects-page__legend flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Bar: your unfinished tickets by status</span>
        {UNFINISHED_GROUPS.map((group) => (
          <span key={group} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: GROUP_META[group].color }} />
            {GROUP_META[group].label}
          </span>
        ))}
        {ticketsError && <span className="text-destructive">Your tickets could not be loaded, so counts are hidden.</span>}
      </div>

      {projectsStatus === "loading" || projectsStatus === "idle" ? (
        <div className="projects-page__grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="projects-page__skeleton h-52 w-full rounded-xl" />
          ))}
        </div>
      ) : projectsStatus === "failed" ? (
        <Card className="projects-page__error items-center gap-3 py-10 text-center">
          <AlertTriangle className="size-6 text-destructive" />
          <p className="text-sm text-destructive">{projectsError ?? "Could not load projects."}</p>
          <Button variant="outline" size="sm" onClick={retry} disabled={info?.id === undefined}>
            <RotateCw /> Try again
          </Button>
        </Card>
      ) : allProjects.length === 0 ? (
        <Card className="projects-page__empty items-center gap-2 py-10 text-center">
          <FolderKanban className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">You are not a member of any project yet.</p>
        </Card>
      ) : visibleProjects.length === 0 ? (
        <Card className="projects-page__no-match items-center gap-3 py-10 text-center">
          <SearchIcon className="size-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No {stateFilter === "all" ? "" : `${stateFilter} `}projects match{query ? ` "${query}"` : ""}.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setQuery("");
              setStateFilter("all");
            }}
          >
            Show all projects
          </Button>
        </Card>
      ) : (
        <div className="projects-page__grid grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visibleProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              stats={statsOf(project.id)}
              statsReady={statsReady}
              isCurrent={currentProject === String(project.id)}
              isDefault={defaultProject === String(project.id)}
              openProjectUrl={getProjectUrl(settings?.instanceUrl, project.identifier)}
              onOpen={() => openProject(project.id)}
              onToggleDefault={() => toggleDefault(project.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
