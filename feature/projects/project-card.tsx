"use client";

/**
 * Projects page → one project: identity, the signed-in user's own tickets in it (status bar,
 * unfinished / QC / overdue), and actions to work on it here, make it the default, or open it in
 * OpenProject.
 */
import { ArrowRight, CircleAlert, ExternalLink, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { CHART_CATEGORICAL, CHART_COLORS } from "@/core/colors/chart-theme";
import type { OpenProjectProjectSummary } from "@/core/domain/types";
import { cn } from "@/core/utils";
import { UNFINISHED_GROUPS, type ProjectTicketStats, type UnfinishedGroup } from "./project-stats";

export const GROUP_META: Record<UnfinishedGroup, { label: string; color: string }> = {
  open: { label: "Open", color: CHART_COLORS.slate },
  pending: { label: "Pending", color: CHART_COLORS.yellow },
  inProgress: { label: "In progress", color: CHART_COLORS.blue },
  review: { label: "QC", color: CHART_COLORS.purple },
};

/** Stable colour per project, so a project keeps its colour across visits. */
function projectColor(identifier: string): string {
  let hash = 0;
  for (const char of identifier) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return CHART_CATEGORICAL[Math.abs(hash) % CHART_CATEGORICAL.length];
}

function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[1][0]}`).toUpperCase();
}

function StatusBar({ stats }: Readonly<{ stats: ProjectTicketStats }>) {
  if (stats.unfinished === 0) {
    return <div className="project-card__bar project-card__bar--empty h-2 rounded-full bg-muted" aria-hidden />;
  }
  return (
    <div
      className="project-card__bar progress-shimmer flex h-2 overflow-hidden rounded-full bg-muted"
      role="img"
      aria-label={UNFINISHED_GROUPS.map((group) => `${GROUP_META[group].label} ${stats.byGroup[group]}`).join(", ")}
    >
      {UNFINISHED_GROUPS.filter((group) => stats.byGroup[group] > 0).map((group) => (
        <div
          key={group}
          className="project-card__bar-segment h-full transition-[width] duration-500"
          style={{ width: `${(stats.byGroup[group] / stats.unfinished) * 100}%`, backgroundColor: GROUP_META[group].color }}
          title={`${GROUP_META[group].label}: ${stats.byGroup[group]}`}
        />
      ))}
    </div>
  );
}

function Metric({ value, label, tone }: Readonly<{ value: number | null; label: string; tone?: "danger" }>) {
  return (
    <div className="project-card__metric flex flex-col">
      <span
        className={cn(
          "project-card__metric-value text-xl font-semibold tabular-nums font-number",
          value === null && "text-muted-foreground",
          tone === "danger" && value ? "text-destructive" : undefined,
        )}
      >
        {value ?? "—"}
      </span>
      <span className="project-card__metric-label text-[11px] text-muted-foreground">{label}</span>
    </div>
  );
}

export function ProjectCard({
  project,
  stats,
  statsReady,
  isCurrent,
  isDefault,
  openProjectUrl,
  onOpen,
  onToggleDefault,
}: Readonly<{
  project: OpenProjectProjectSummary;
  stats: ProjectTicketStats;
  /** False while the user's tickets are still loading: numbers show as "—". */
  statsReady: boolean;
  isCurrent: boolean;
  isDefault: boolean;
  openProjectUrl: string;
  onOpen: () => void;
  onToggleDefault: () => void;
}>) {
  const color = projectColor(project.identifier);
  return (
    <Card
      className={cn(
        "project-card group relative gap-3 overflow-hidden py-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md",
        isCurrent && "project-card--current ring-2 ring-primary/60",
        !project.active && "project-card--archived opacity-75",
      )}
    >
      <span className="project-card__accent absolute inset-y-0 left-0 w-1" style={{ backgroundColor: color }} aria-hidden />
      <CardHeader className="project-card__header flex flex-row items-start gap-3 px-4">
        <div
          className="project-card__avatar flex size-10 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-white"
          style={{ backgroundColor: color }}
          aria-hidden
        >
          {initials(project.name)}
        </div>
        <div className="project-card__identity min-w-0 flex-1">
          <h3 className="project-card__name truncate font-medium leading-tight" title={project.name}>
            {project.name}
          </h3>
          <p className="project-card__identifier truncate font-mono text-xs text-muted-foreground">
            {project.identifier} · #{project.id}
          </p>
          <div className="project-card__badges mt-1.5 flex flex-wrap gap-1">
            {isCurrent && <Badge className="project-card__badge project-card__badge--current">Current</Badge>}
            {isDefault && <Badge variant="secondary" className="project-card__badge project-card__badge--default">Default</Badge>}
            {!project.active && <Badge variant="outline" className="project-card__badge project-card__badge--archived">Archived</Badge>}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="project-card__default-toggle -mt-1 -mr-2 size-8 shrink-0"
          onClick={onToggleDefault}
          aria-pressed={isDefault}
          aria-label={isDefault ? `Stop opening ${project.name} by default` : `Open ${project.name} by default`}
          title={isDefault ? "Default project (click to clear)" : "Make this the default project"}
        >
          <Star className={cn("size-4", isDefault ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
        </Button>
      </CardHeader>

      <CardContent className="project-card__content space-y-3 px-4">
        <div className="project-card__metrics grid grid-cols-3 gap-2">
          <Metric value={statsReady ? stats.unfinished : null} label="My unfinished" />
          <Metric value={statsReady ? stats.byGroup.review : null} label="In QC" />
          <Metric value={statsReady ? stats.overdue : null} label="Overdue" tone="danger" />
        </div>
        {statsReady ? <StatusBar stats={stats} /> : <div className="project-card__bar h-2 animate-pulse rounded-full bg-muted" />}
        {statsReady && stats.unfinished === 0 && (
          <p className="project-card__all-clear text-xs text-muted-foreground">
            {stats.done > 0 ? `Nothing unfinished · ${stats.done} done` : "No tickets assigned to you"}
          </p>
        )}
        {statsReady && stats.overdue > 0 && (
          <p className="project-card__overdue-note flex items-center gap-1 text-xs text-destructive">
            <CircleAlert className="size-3.5" /> {stats.overdue} past the deadline
          </p>
        )}
      </CardContent>

      <CardFooter className="project-card__footer mt-auto gap-2 px-4">
        <Button size="sm" className="project-card__open flex-1" onClick={onOpen}>
          {isCurrent ? "Go to project" : "Work on this project"}
          <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
        </Button>
        <Button asChild variant="outline" size="sm" className="project-card__external">
          <a href={openProjectUrl} target="_blank" rel="noopener noreferrer" title="Open in OpenProject">
            <ExternalLink />
            <span className="sr-only">Open {project.name} in OpenProject</span>
          </a>
        </Button>
      </CardFooter>
    </Card>
  );
}
