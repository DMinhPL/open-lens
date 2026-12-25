"use client";

/**
 * Story Map: a parking lot diagram of energy batteries (hierarchy only, D39) wired to a reactor core holding the
 * project's charge (D41). Each Epic is a battery charged to
 * its roll-up that unlocks like a chest into its top-level story batteries and Epic work; each story battery
 * unlocks into its child stories and direct work, level by level (D33, D34, D37).
 * Spec: @doc/specs/2026-12-25/story-map-parking-lot-diagram. Data: `computeStoryMap` (core/domain/story-map.ts).
 */
import { useCallback, useMemo, useState } from "react";
import { SearchIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StreamStatus } from "@/components/streaming/stream-status";
import type { StoryBox, StoryMapReport } from "@/core/domain/story-map";
import { useFilters } from "@/core/filters-context";
import { MemberTicketsDialog, type MemberTicketsSelection } from "@/feature/pm/components/member-tickets-dialog";
import { ReportNotice } from "@/feature/pm/components/report-notices";
import { SectionSkeleton } from "@/feature/pm/components/section-skeleton";
import { StatTile } from "@/feature/pm/components/stat-tile";
import type { ShowTickets } from "@/feature/pm/components/ticket-count-button";
import { type ChestContext, type OpenCrate, StoryCrateView } from "./components/story-crate-view";
import { StoryMapSectionHelp } from "./components/story-map-help";
import { CHARGE_BANDS } from "./components/story-parts";
import { StoryPowerGrid } from "./components/story-power-grid";
import { STORY_STATE_LEGEND, STORY_STATE_META, storyAsTicket } from "./story-states";
import { useStoryMapReportStream } from "./use-story-map-report-stream";

const DIALOG_DESCRIPTION = "Select a story number or title to open it in OpenProject.";

/** Search is visibility-only (D32): it never changes a roll-up. Matches keep their ancestors, which count the matches inside them. */
function searchStories(report: StoryMapReport | null | undefined, query: string) {
  const text = query.trim().toLowerCase().replace(/^#/, "");
  if (!report || !text) return { matches: new Set<number>(), visible: null, matchesInside: new Map<number, number>() };
  const matches = new Set<number>();
  const visible = new Set<number>();
  const matchesInside = new Map<number, number>();
  for (const group of report.groups) {
    const byId = new Map(group.boxes.map((box) => [box.id, box]));
    const rackMatches = group.title.toLowerCase().includes(text) || String(group.epicId ?? "") === text;
    for (const box of group.boxes) {
      const hit = box.title.toLowerCase().includes(text) || String(box.id) === text;
      if (hit) matches.add(box.id);
      if (!hit && !rackMatches) continue;
      visible.add(box.id);
      // Keep every ancestor so the match can be reached by unlocking them; each counts it as a match inside.
      const seen = new Set<number>([box.id]);
      for (let parent = box.parentStoryId; parent !== null && !seen.has(parent); parent = byId.get(parent)?.parentStoryId ?? null) {
        seen.add(parent);
        visible.add(parent);
        if (hit) matchesInside.set(parent, (matchesInside.get(parent) ?? 0) + 1);
      }
      if (rackMatches) for (const id of box.childStoryIds) visible.add(id);
    }
  }
  return { matches, visible, matchesInside };
}

export default function StoryMapPage() {
  const { project, projects, dateRange } = useFilters();
  const projectId = project === "all" ? null : Number(project);
  const state = useStoryMapReportStream(projectId && Number.isSafeInteger(projectId) ? { projectId, range: dateRange } : null);
  const [selection, setSelection] = useState<MemberTicketsSelection | null>(null);
  const [crate, setCrate] = useState<OpenCrate | null>(null);
  const [query, setQuery] = useState("");
  const report = state.report;

  const stories = useMemo(() => (report?.groups ?? []).flatMap((group) => group.boxes.filter((box) => box.kind === "story" && box.listed)), [report]);
  const storyLists = useMemo(
    () => ({
      all: stories.map(storyAsTicket),
      complete: stories.filter((box) => box.state === "complete").map(storyAsTicket),
      attention: stories.filter((box) => box.state === "attention").map(storyAsTicket),
      notBrokenDown: stories.filter((box) => box.state === "notBrokenDown").map(storyAsTicket),
    }),
    [stories],
  );
  const boxById = useMemo(() => new Map((report?.groups ?? []).flatMap((group) => group.boxes.filter((box) => box.kind === "story").map((box) => [box.id, box]))), [report]);
  const boxByKey = useMemo(() => new Map((report?.groups ?? []).flatMap((group) => [group.epic, ...group.boxes].map((box) => [box.key, box]))), [report]);
  const search = useMemo(() => searchStories(report, query), [report, query]);

  const openCrate = useCallback(
    (box: StoryBox, source: HTMLElement) =>
      setCrate({ box, source, rackTitle: "Story Map" }),
    [],
  );

  if (!projectId) return <ReportNotice className="story-map-page__no-project">Select a specific project to view the Story Map.</ReportNotice>;
  if (state.error && !report) return <StoryMapStatus state={state} />;

  const loading = state.isLoading && !report;
  const partial = !!report && !state.isComplete;
  const projectName = projects.find((candidate) => candidate.id === projectId)?.name ?? "Selected project";
  const showStories: ShowTickets = (title, context, tickets) => setSelection({ memberName: title, columnLabel: context, tickets });
  const summary = report?.summary;
  const chestContext: ChestContext = { boxById, boxByKey, loading: partial, matches: search.matches, matchesInside: search.matchesInside };
  // Newest Epic first, No Epic last (D42); re-sorted here so a report cached before an order change still shows right.
  const groups = [...(report?.groups ?? [])].sort((a, b) => Number(a.epicId === null) - Number(b.epicId === null) || (b.epicId ?? 0) - (a.epicId ?? 0));
  // One battery per Epic (D37). Search keeps an Epic whose name or stories match.
  const searchText = query.trim().toLowerCase().replace(/^#/, "");
  const epicMatches = (group: (typeof groups)[number]) => !!searchText && (group.title.toLowerCase().includes(searchText) || String(group.epicId ?? "") === searchText);
  const storyMatchesIn = (group: (typeof groups)[number]) => group.boxes.filter((box) => box.kind === "story" && search.matches.has(box.id)).length;
  const epics = groups.filter((group) => search.visible === null || epicMatches(group) || storyMatchesIn(group) > 0);
  const issues = report?.issues;

  return (
    <div className="story-map-page flex flex-col gap-6" aria-busy={state.isLoading || (!!report && !state.isComplete && !state.error)}>
      <StoryMapStatus state={state} />
      <div className="story-map-page__header">
        <h1 className="story-map-page__title text-xl font-semibold">Story Map</h1>
        <p className="story-map-page__subtitle text-sm text-muted-foreground">
          {projectName} · {dateRange.from} → {dateRange.to}
        </p>
      </div>

      <Card className="story-map-page__summary">
        <CardHeader className="story-map-page__summary-header">
          <div className="flex items-baseline justify-between gap-4">
            <CardTitle className="text-sm">User Stories</CardTitle>
            <StoryMapSectionHelp topic="summary" />
          </div>
          <CardDescription className="text-xs">Unfinished stories, plus stories that finished inside the selected range. Select a number to list them.</CardDescription>
        </CardHeader>
        <CardContent className="story-map-page__tiles grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Stories" value={summary?.stories ?? "—"} tickets={storyLists.all} onShowTickets={showStories} context="On the map" />
          <StatTile label="Complete" value={summary?.complete ?? "—"} color={STORY_STATE_META.complete.color} tickets={storyLists.complete} onShowTickets={showStories} context="Every work item done" />
          <StatTile label="Needs attention" value={summary?.attention ?? "—"} color={STORY_STATE_META.attention.color} tickets={storyLists.attention} onShowTickets={showStories} context="Overdue work or past target date" />
          <StatTile label="Not broken down" value={summary?.notBrokenDown ?? "—"} color={STORY_STATE_META.notBrokenDown.color} tickets={storyLists.notBrokenDown} onShowTickets={showStories} context="No eligible Task, Bug or Feedback" />
        </CardContent>
      </Card>

      <section className="story-map-page__map flex flex-col gap-4" aria-label="Story Map">
        <div className="story-map-page__toolbar flex flex-wrap items-center gap-3">
          <label className="story-map-page__search relative ml-auto flex w-full items-center sm:w-64">
            <span className="sr-only">Search Epics and stories by title or number</span>
            <SearchIcon className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" aria-hidden />
            <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Epics, stories or #id" className="pl-7" />
          </label>
        </div>

        <div className="story-map-page__map-head flex flex-wrap items-center justify-between gap-3">
          <ul className="story-map-page__legend flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Battery states">
            {STORY_STATE_LEGEND.map((key) => (
              <li key={key} className="flex items-center gap-1.5" title={STORY_STATE_META[key].meaning}>
                <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: STORY_STATE_META[key].color }} />
                {STORY_STATE_META[key].label}
              </li>
            ))}
          </ul>
          <ul className="story-map-page__charge-legend flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="Battery charge colours">
            <li>Charge:</li>
            {[...CHARGE_BANDS].reverse().map((band) => (
              <li key={band.min} className="flex items-center gap-1">
                <span aria-hidden className="h-2.5 w-4 rounded-[2px]" style={{ backgroundColor: band.color, boxShadow: `0 0 4px ${band.color}` }} />
                <span className="font-number">{band.label}</span>
              </li>
            ))}
          </ul>
          <StoryMapSectionHelp topic="map" />
        </div>

        {issues && (issues.cycleStoryIds.length > 0 || issues.duplicateIds.length > 0) ? (
          <p className="story-map-page__issues rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200" role="note">
            {issues.cycleStoryIds.length > 0 ? (
              <>
                Parent links loop between stories <span className="font-number">{issues.cycleStoryIds.map((id) => `#${id}`).join(", ")}</span>: they are shown at the top
                level. Fix the parents in OpenProject.{" "}
              </>
            ) : null}
            {issues.duplicateIds.length > 0 ? (
              <>
                <span className="font-number">{issues.duplicateIds.length}</span> work package{issues.duplicateIds.length === 1 ? "" : "s"} arrived twice and{" "}
                {issues.duplicateIds.length === 1 ? "is" : "are"} counted once.
              </>
            ) : null}
          </p>
        ) : null}

        {loading ? (
          <SectionSkeleton className="story-map-page__skeleton" label="Loading the Story Map" />
        ) : report && report.groups.length > 0 ? (
          epics.length === 0 ? (
            <ReportNotice className="story-map-page__no-match">No Epic or story matches “{query.trim()}”.</ReportNotice>
          ) : (
            <StoryPowerGrid
              projectName={projectName}
              epics={epics}
              work={report.summary.work}
              onOpen={openCrate}
              loading={partial}
              isMatched={epicMatches}
              matchesInside={storyMatchesIn}
            />
          )
        ) : (
          <ReportNotice className="story-map-page__empty">
            No User Stories to show: none is unfinished, and none finished inside the selected range.
          </ReportNotice>
        )}
      </section>

      {partial ? (
        <p className="story-map-page__partial-notice text-xs text-muted-foreground">Partial data: more work packages or history are loading, so roll-ups marked … may still change.</p>
      ) : null}
      <MemberTicketsDialog selection={selection} onClose={() => setSelection(null)} description={DIALOG_DESCRIPTION} />
      <StoryCrateView crate={crate} context={chestContext} onClosed={() => setCrate(null)} />
    </div>
  );
}

function StoryMapStatus({ state }: Readonly<{ state: ReturnType<typeof useStoryMapReportStream> }>) {
  return <StreamStatus pageClassName="story-map-page__status" {...state} updatingLabel="Updating the Story Map" initialErrorLabel="Unable to load the Story Map" />;
}
