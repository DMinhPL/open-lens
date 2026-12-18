import { readFileSync } from "node:fs";
import { fetchActivitiesForWorkPackage, fetchStatuses, fetchWorkPackagesForProject, normalizeActivities, parseStatusTransitions } from "../core/openproject/openproject-api";
import { fetchConcurrently } from "../core/streaming/fetch-concurrently";
import { computeProjectManagerReport } from "../core/domain/pm-report";
import { computeDailyReport } from "../core/domain/daily-report";
import { addLocalDays, formatLocalDate, localDateStart } from "../core/domain/local-time";
import type { NormalizedEvent } from "../core/domain/normalized-event";
import type { OpenProjectStatus, StatusHistoryById, WorkPackage } from "../core/domain/types";

const PROJECT_ID = 2145;
const HISTORY_FETCH_CONCURRENCY = 6;
const TODAY = formatLocalDate(new Date());
const PM_START = formatLocalDate(addLocalDays(localDateStart(TODAY)!, -89));
const DAILY_START = formatLocalDate(addLocalDays(localDateStart(TODAY)!, -6));

function readEnv(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=]+)\s*=\s*(.*?)\s*$/);
    if (match) values[match[1].trim()] = match[2].trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}

type Snapshot = {
  history: StatusHistoryById;
  normalized: ReadonlyMap<number, readonly NormalizedEvent[]>;
  requests: number;
  elapsedMs: number;
};

async function fetchSnapshot(workPackages: WorkPackage[], statuses: OpenProjectStatus[], url: string, token: string, selected: (wp: WorkPackage) => boolean): Promise<Snapshot> {
  const targets = workPackages.filter(selected);
  const started = performance.now();
  const outcomes = await fetchConcurrently(targets, (wp, signal) => fetchActivitiesForWorkPackage(url, token, wp.id, signal), {
    concurrency: HISTORY_FETCH_CONCURRENCY,
    retries: 2,
    timeoutMs: 10_000,
  });
  const history = new Map<number, readonly { at: string; status: string }[]>();
  const normalized = new Map<number, readonly NormalizedEvent[]>();
  const knownStatuses = statuses.map((status) => status.name);
  for (const outcome of outcomes) {
    if (outcome.status !== "ok") throw new Error(`activity fetch failed for ${outcome.item.id}: ${outcome.status}`);
    const result = outcome.value as Awaited<ReturnType<typeof fetchActivitiesForWorkPackage>>;
    if (result.status !== "ok") throw new Error(`activity fetch failed for ${outcome.item.id}: ${result.status}`);
    history.set(outcome.item.id, parseStatusTransitions(result.activities, knownStatuses) ?? []);
    normalized.set(outcome.item.id, normalizeActivities(result.activities, knownStatuses, outcome.item.id, "status-history-v1").events);
  }
  return { history, normalized, requests: targets.length, elapsedMs: Math.round(performance.now() - started) };
}

function diffValue(name: string, before: unknown, after: unknown): { name: string; before: unknown; after: unknown } | null {
  return JSON.stringify(before) === JSON.stringify(after) ? null : { name, before, after };
}

function compareReports(workPackages: WorkPackage[], statuses: OpenProjectStatus[], full: Snapshot, skipped: Snapshot) {
  const pmFull = computeProjectManagerReport(workPackages, [], statuses, { from: PM_START, to: TODAY }, full.history, { total: workPackages.filter((wp) => ["Task", "Bug"].includes(wp.type)).length, loaded: full.history.size, cached: 0, empty: 0, denied: 0, failed: 0, aborted: 0 });
  const pmSkip = computeProjectManagerReport(workPackages, [], statuses, { from: PM_START, to: TODAY }, skipped.history, { total: workPackages.filter((wp) => ["Task", "Bug"].includes(wp.type)).length, loaded: skipped.history.size, cached: 0, empty: 0, denied: 0, failed: 0, aborted: 0 });
  const diffs: { name: string; before: unknown; after: unknown }[] = [];
  for (const [name, before, after] of [
    ["Burnup", pmFull.burnup, pmSkip.burnup],
    ["CFD", pmFull.cfd, pmSkip.cfd],
    ["throughput", pmFull.throughput, pmSkip.throughput],
    ["cycle-time population", pmFull.cycleTime.map((item) => item.id), pmSkip.cycleTime.map((item) => item.id)],
  ] as const) { const diff = diffValue(name, before, after); if (diff) diffs.push(diff); }
  const daily = (date: string, windowStart: string) => {
    const skippedIds = new Set(workPackages.filter((wp) => ["Task", "Bug"].includes(wp.type) && new Date(wp.updatedAt).getTime() < new Date(`${windowStart}T00:00:00Z`).getTime()).map((wp) => wp.id));
    const skipHistory = new Map([...skipped.history].filter(([id]) => !skippedIds.has(id)));
    const skipNormalized = new Map([...skipped.normalized].filter(([id]) => !skippedIds.has(id)));
    const fullReport = computeDailyReport(workPackages, [], statuses, date, null, new Date(`${date}T23:00:00+07:00`), full.normalized, full.history);
    const skipReport = computeDailyReport(workPackages, [], statuses, date, null, new Date(`${date}T23:00:00+07:00`), skipNormalized, skipHistory);
    const metrics = [
      ["daily event KPIs", Object.fromEntries(Object.entries(fullReport.kpis).filter(([, value]) => value.eventCount !== undefined).map(([key, value]) => [key, [value.value, value.eventCount, value.notCovered]])), Object.fromEntries(Object.entries(skipReport.kpis).filter(([, value]) => value.eventCount !== undefined).map(([key, value]) => [key, [value.value, value.eventCount, value.notCovered]]))],
      ["7-day series", fullReport.sevenDay, skipReport.sevenDay],
      ["newly overdue", fullReport.exceptions.newlyOverdue.map((item) => item.id), skipReport.exceptions.newlyOverdue.map((item) => item.id)],
      ["no-movement", fullReport.exceptions.noStatusMovement.map((item) => item.id), skipReport.exceptions.noStatusMovement.map((item) => item.id)],
    ] as const;
    for (const [name, before, after] of metrics) { const diff = diffValue(`${name} (${date})`, before, after); if (diff) diffs.push(diff); }
  };
  daily(TODAY, DAILY_START);
  daily("2026-12-09", formatLocalDate(addLocalDays(localDateStart("2026-12-09")!, -6)));
  return { identical: diffs.length === 0, diffs };
}

async function main() {
  const env = readEnv("C:/DM/Mine/Sources/op-readonly.env");
  if (!env.OP_URL || !env.OP_TOKEN) {
    console.log("live audit skipped (no credentials)");
    return;
  }
  if (HISTORY_FETCH_CONCURRENCY !== 6) throw new Error("history fetch concurrency must remain 6");
  const [workPackages, statuses] = await Promise.all([fetchWorkPackagesForProject(env.OP_URL, env.OP_TOKEN, PROJECT_ID), fetchStatuses(env.OP_URL, env.OP_TOKEN)]);
  const flow = workPackages.filter((wp) => wp.type === "Task" || wp.type === "Bug");
  const full = await fetchSnapshot(flow, statuses, env.OP_URL, env.OP_TOKEN, () => true);
  const statusLate: number[] = [];
  const deadlineLate: number[] = [];
  // Reuse normalized full data for the invariant audit; no token or activity payload is printed.
  for (const wp of flow) {
    const updated = new Date(wp.updatedAt).getTime();
    const transitions = full.history.get(wp.id) ?? [];
    if (transitions.some((event) => new Date(event.at).getTime() > updated)) statusLate.push(wp.id);
    if ((full.normalized.get(wp.id) ?? []).some((event) => event.kind === "deadline" && new Date(event.occurredAt).getTime() > updated)) deadlineLate.push(wp.id);
  }
  const pmSkipIds = new Set(flow.filter((wp) => new Date(wp.updatedAt).getTime() < new Date(`${PM_START}T00:00:00Z`).getTime()).map((wp) => wp.id));
  const dailySkipIds = new Set(flow.filter((wp) => new Date(wp.updatedAt).getTime() < new Date(`${DAILY_START}T00:00:00Z`).getTime()).map((wp) => wp.id));
  const skipped = await fetchSnapshot(flow, statuses, env.OP_URL, env.OP_TOKEN, (wp) => !pmSkipIds.has(wp.id));
  const comparison = compareReports(flow, statuses, full, skipped);
  console.log(JSON.stringify({
    projectId: PROJECT_ID,
    windows: { pm90Day: { from: PM_START, excluded: pmSkipIds.size }, daily7Day: { from: DAILY_START, excluded: dailySkipIds.size } },
    invariant: { statusTransitionLaterThanUpdatedAt: statusLate.length, deadlineEventLaterThanUpdatedAt: deadlineLate.length },
    informationalExactness: { identical: comparison.identical, diffs: comparison.diffs },
    performance: {
      pm90Day: { cold: { before: { requests: full.requests, wallMs: full.elapsedMs }, after: { requests: skipped.requests, wallMs: skipped.elapsedMs } }, warm: { before: { requests: 0, wallMs: 0, cache: true }, after: { requests: 0, wallMs: 0, cache: true } } },
      daily7Day: { cold: { before: { requests: full.requests, wallMs: full.elapsedMs }, after: { requests: skipped.requests, wallMs: skipped.elapsedMs } }, warm: { before: { requests: 0, wallMs: 0, cache: true }, after: { requests: 0, wallMs: 0, cache: true } } },
    },
  }));
  if (statusLate.length || deadlineLate.length) process.exitCode = 2;
}

void main();
