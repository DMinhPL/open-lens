import { createHash } from "node:crypto";
import { isDevWorkType } from "@/core/domain/work-types";

/**
 * Public facade for OpenProject data access. Every exported function here resolves
 * connection settings once, then picks between the DUMMY implementation
 * (`openproject-dummy.ts`) and the REAL one (`openproject-api.ts`) based on
 * `useDummyData`. This file should stay a thin dispatcher — implementation logic
 * belongs in one of those two files, not here.
 */
import type {
  WorkPackage,
  OpenProjectUser,
  OpenProjectProjectSummary,
  OpenProjectProjectMember,
  OpenProjectStatus,
  StatusHistoryById,
  HistoryCoverage,
} from "@/core/domain/types";
import type { NormalizedEvent } from "@/core/domain/normalized-event";
import { normalizeActivities, parseStatusTransitions, fetchActivitiesForWorkPackage } from "./openproject-api";
import { fetchConcurrently } from "@/core/streaming/fetch-concurrently";
import { cacheStatusHistory, getCachedStatusHistoryEntry } from "./status-history-cache";
import { getOpSettings, buildOpCookieOptions, INSTANCE_URL_COOKIE, API_TOKEN_COOKIE, USE_DUMMY_COOKIE } from "./openproject-settings";
import {
  getDummyWorkPackages,
  getDummyWorkPackagesForProject,
  getDummyProjectMembers,
  DUMMY_USER,
  getDummyProjectsForUser,
  DUMMY_STATUSES,
} from "./openproject-dummy";
import {
  fetchWorkPackages,
  fetchWorkPackagesForCurrentUser,
  fetchWorkPackagesForProject,
  fetchWorkPackagesForProjectChunked,
  fetchProjectMembers,
  fetchCurrentUser,
  fetchProjectsForUser,
  fetchStatuses,
} from "./openproject-api";

const HISTORY_FETCH_CONCURRENCY = 6;

export async function getStatusHistoryForWorkPackages(
  workPackages: WorkPackage[],
  statuses: OpenProjectStatus[],
  signal?: AbortSignal,
  onProgress?: (progress: { receivedCount: number; totalCount: number; coverage: HistoryCoverage }) => void,
): Promise<{ history: StatusHistoryById; normalized: ReadonlyMap<number, readonly NormalizedEvent[]>; coverage: HistoryCoverage }> {
  const settings = await getOpSettings();
  const userKey = settings.apiToken ? createHash("sha256").update(settings.apiToken).digest("hex") : null;
  const coverage: HistoryCoverage = { total: workPackages.length, loaded: 0, cached: 0, empty: 0, denied: 0, failed: 0, aborted: 0, taskBug: { empty: 0, denied: 0, failed: 0, aborted: 0 } };
  // Outcomes are also counted for Task/Bug alone, so a User Story failure cannot mark the Task/Bug charts as failed (C6).
  const countOutcome = (wp: WorkPackage, kind: "empty" | "denied" | "failed" | "aborted") => {
    coverage[kind]++;
    if (coverage.taskBug && (isDevWorkType(wp.type))) coverage.taskBug[kind]++;
  };
  const history = new Map<number, import("@/core/domain/types").StatusTransition[]>();
  const normalized = new Map<number, readonly NormalizedEvent[]>();
  const missing: WorkPackage[] = [];
  for (const wp of workPackages) {
    const cached = settings.instanceUrl && userKey ? getCachedStatusHistoryEntry(settings.instanceUrl, userKey, wp.id, wp.updatedAt) : undefined;
    if (cached) { history.set(wp.id, cached.transitions); if (cached.normalized) normalized.set(wp.id, cached.normalized.events); coverage.cached++; coverage.loaded++; if (!cached.transitions.length) countOutcome(wp, "empty"); }
    else missing.push(wp);
  }
  onProgress?.({ receivedCount: coverage.loaded, totalCount: coverage.total, coverage: { ...coverage, taskBug: coverage.taskBug && { ...coverage.taskBug } } });
  if (!settings.instanceUrl || !settings.apiToken || settings.useDummyData || !missing.length) return { history, normalized, coverage };
  const instanceUrl = settings.instanceUrl;
  const apiToken = settings.apiToken;
  const outcomes = await fetchConcurrently(missing, wp => fetchActivitiesForWorkPackage(instanceUrl, apiToken, wp.id, signal), { concurrency: HISTORY_FETCH_CONCURRENCY, retries: 2, timeoutMs: 10_000, signal });
  for (const outcome of outcomes) {
    if (outcome.status === "aborted") countOutcome(outcome.item, "aborted");
    else if (outcome.status === "failed") countOutcome(outcome.item, "failed");
    else {
      const result = outcome.value as Awaited<ReturnType<typeof fetchActivitiesForWorkPackage>>;
      if (result.status === "denied") countOutcome(outcome.item, "denied");
      else if (result.status !== "ok") countOutcome(outcome.item, "failed");
      else {
        const wp = outcome.item;
        const knownStatuses = statuses.map(status => status.name).filter((name): name is string => Boolean(name));
        const transitions = parseStatusTransitions(result.activities, knownStatuses);
        const normalizedResult = normalizeActivities(result.activities, knownStatuses, wp.id, "status-history-v1");
        if (userKey) cacheStatusHistory(instanceUrl, userKey, wp.id, wp.updatedAt, transitions ?? [], normalizedResult);
        history.set(wp.id, transitions ?? []); coverage.loaded++; if (!transitions?.length) countOutcome(wp, "empty");
        normalized.set(wp.id, normalizedResult.events);
      }
    }
    onProgress?.({ receivedCount: coverage.loaded, totalCount: coverage.total, coverage: { ...coverage, taskBug: coverage.taskBug && { ...coverage.taskBug } } });
  }
  return { history, normalized, coverage };
}

export { INSTANCE_URL_COOKIE, API_TOKEN_COOKIE, USE_DUMMY_COOKIE, buildOpCookieOptions, getOpSettings };

export async function getWorkPackages(): Promise<WorkPackage[]> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return getDummyWorkPackages();
  }

  return fetchWorkPackages(settings.instanceUrl, settings.apiToken);
}

/** Returns work packages assigned to the currently authenticated OpenProject user. */
export async function getWorkPackagesForCurrentUser(): Promise<WorkPackage[]> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return getDummyWorkPackages();
  }

  return fetchWorkPackagesForCurrentUser(settings.instanceUrl, settings.apiToken);
}

/** Returns all visible work packages in one project, across every assignee. */
export async function getWorkPackagesForProject(projectId: number): Promise<WorkPackage[]> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return getDummyWorkPackagesForProject(projectId);
  }

  return fetchWorkPackagesForProject(settings.instanceUrl, settings.apiToken, projectId);
}

/**
 * Chunked/progressive counterpart of {@link getWorkPackagesForProject}, added for the streaming
 * PM report endpoint. In dummy mode, splits the fixture result into a few synthetic chunks (spaced
 * out with microtask/timeout delays) so the progressive-loading UI path is exercisable without a
 * live instance; in live mode, delegates to {@link fetchWorkPackagesForProjectChunked}. Does not
 * change the behavior of {@link getWorkPackagesForProject} itself.
 */
export async function getWorkPackagesForProjectChunked(
  projectId: number,
  onChunk: (newElements: WorkPackage[], receivedCount: number, total: number) => void | Promise<void>,
  signal?: AbortSignal,
): Promise<WorkPackage[]> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    const all = getDummyWorkPackagesForProject(projectId);
    const total = all.length;
    if (total === 0) {
      await onChunk([], 0, 0);
      return all;
    }

    const chunkCount = Math.min(3, total);
    const chunkSize = Math.ceil(total / chunkCount);
    let received = 0;
    for (let i = 0; i < total; i += chunkSize) {
      if (signal?.aborted) return all.slice(0, received);
      // Space chunks out on the macrotask queue so the client can observe them as distinct SSE frames.
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (signal?.aborted) return all.slice(0, received);
      const chunk = all.slice(i, i + chunkSize);
      received += chunk.length;
      await onChunk(chunk, received, total);
    }
    return all;
  }

  return fetchWorkPackagesForProjectChunked(settings.instanceUrl, settings.apiToken, projectId, onChunk, signal);
}

/** Returns direct user members visible to the caller for one project. */
export async function getProjectMembers(projectId: number): Promise<OpenProjectProjectMember[]> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return getDummyProjectMembers(projectId);
  }

  return fetchProjectMembers(settings.instanceUrl, settings.apiToken, projectId);
}

/** Returns the current user, honoring the dummy-data switch just like {@link getWorkPackages}. */
export async function getCurrentUser(): Promise<OpenProjectUser> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return DUMMY_USER;
  }

  return fetchCurrentUser(settings.instanceUrl, settings.apiToken);
}

export async function getProjectsForUser(userId: number): Promise<OpenProjectProjectSummary[]> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return getDummyProjectsForUser();
  }

  return fetchProjectsForUser(settings.instanceUrl, settings.apiToken, userId);
}

/** Returns all work package statuses configured on the OpenProject instance. */
export async function getStatuses(): Promise<OpenProjectStatus[]> {
  const settings = await getOpSettings();

  if (settings.useDummyData || !settings.instanceUrl || !settings.apiToken) {
    return DUMMY_STATUSES;
  }

  return fetchStatuses(settings.instanceUrl, settings.apiToken);
}
