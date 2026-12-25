/**
 * REAL OpenProject API implementation. Every function here makes an authenticated
 * HTTP call against a live instance. Nothing in this file returns fixture data —
 * see `openproject-dummy.ts` for that.
 */
import type {
  WorkPackage,
  WorkPackageStatus,
  WorkPackagePriority,
  OpenProjectUser,
  OpenProjectProjectSummary,
  OpenProjectProjectMember,
  OpenProjectStatus,
} from "@/core/domain/types";
import type { PrincipalRef } from "@/core/domain/identity";
import type { NormalizationResult, NormalizedEvent, EventKind, CoverageDiagnostic } from "@/core/domain/normalized-event";
import { fetchAllPages } from "@/core/streaming/paginated-fetch";

/**
 * Single point of contact for authenticated GET requests against a live OpenProject
 * instance. Centralizes Basic-auth header construction and error handling so every
 * endpoint (work packages, users, projects, ...) goes through the same path.
 */
async function openProjectGet<T>(
  instanceUrl: string,
  apiToken: string,
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const auth = Buffer.from(`apikey:${apiToken}`).toString("base64");
  const res = await fetch(`${instanceUrl.replace(/\/$/, "")}${path}`, {
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    signal,
  });

  if (!res.ok) {
    throw new Error(`OpenProject API request failed: ${res.status} ${res.statusText}`);
  }

  return res.json() as Promise<T>;
}

/** Shape of every OpenProject HAL collection response (`_type: "Collection"`). */
interface HalCollection<T> {
  total: number;
  count: number;
  _embedded: { elements: T[] };
}

const PROJECT_COLLECTION_PAGE_SIZE = 200;

function projectCollectionPageUrl(path: string, filters: WorkPackageFilter[], offset: number): string {
  const params = new URLSearchParams({
    offset: String(offset),
    pageSize: String(PROJECT_COLLECTION_PAGE_SIZE),
    filters: JSON.stringify(filters),
  });
  return `${path}?${params.toString()}`;
}

/**
 * Fetches every page of a filtered collection (one project's work packages or memberships, or the
 * current user's assigned work packages). Not for unfiltered calls: those span the whole instance. Fetches page 1 to learn the total count, then fires every remaining page in
 * parallel instead of awaiting them one at a time — for a large project, that turns N
 * sequential OpenProject round-trips into effectively one round-trip's worth of latency.
 */
async function fetchProjectCollection<T>(
  instanceUrl: string,
  apiToken: string,
  path: string,
  filters: WorkPackageFilter[],
): Promise<T[]> {
  const firstPage = await openProjectGet<HalCollection<T>>(
    instanceUrl,
    apiToken,
    projectCollectionPageUrl(path, filters, 1),
  );
  const elements = [...(firstPage._embedded?.elements ?? [])];
  const remainingPages = Math.ceil(firstPage.total / PROJECT_COLLECTION_PAGE_SIZE) - 1;
  if (remainingPages <= 0) return elements;
  const pages = await Promise.all(
    Array.from({ length: remainingPages }, (_, i) =>
      openProjectGet<HalCollection<T>>(instanceUrl, apiToken, projectCollectionPageUrl(path, filters, i + 2)),
    ),
  );
  for (const page of pages) elements.push(...(page._embedded?.elements ?? []));

  return elements;
}

type WorkPackageFilter = Record<string, { operator: string; values: string[] }>;

interface RawOpenProjectWorkPackage {
  id: number;
  subject: string;
  percentageDone: number | null;
  createdAt: string;
  updatedAt: string;
  startDate?: string | null;
  dueDate?: string | null;
  customField25?: string | null;
  derivedDueDate?: string | null;
  spentTime?: string | null;
  estimatedTime?: string | null;
  remainingTime?: string | null;
  derivedEstimatedTime?: string | null;
  derivedRemainingTime?: string | null;
  _links: {
    type?: { title?: string };
    status?: { title?: string };
    priority?: { title?: string };
    project?: { href?: string; title?: string };
    parent?: { href?: string; title?: string };
    children?: { href?: string }[];
    assignee?: { title?: string; href?: string } | null;
    author?: { title?: string; href?: string } | null;
    responsible?: { title?: string; href?: string } | null;
  };
}

function mapStatus(title?: string): WorkPackageStatus {
  switch (title) {
    case "Closed":
    case "Rejected":
      return "Closed";
    case "In progress":
    case "In specification":
      return "In progress";
    case "On hold":
      return "On hold";
    default:
      return "New";
  }
}

function mapPriority(title?: string): WorkPackagePriority {
  switch (title) {
    case "Low":
      return "Low";
    case "High":
      return "High";
    case "Immediate":
      return "Immediate";
    default:
      return "Normal";
  }
}

function durationToHours(duration?: string | null): number | undefined {
  if (!duration) return undefined;

  const match = duration.match(
    /^P(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/,
  );
  if (!match) return undefined;

  const [, weeks = "0", days = "0", hours = "0", minutes = "0", seconds = "0"] = match;
  return (
    Number(weeks) * 168 +
    Number(days) * 24 +
    Number(hours) +
    Number(minutes) / 60 +
    Number(seconds) / 3600
  );
}

function idFromHref(href?: string): number | undefined {
  if (!href) return undefined;

  const match = href.match(/\/(\d+)\/?(?:[?#].*)?$/);
  return match ? Number(match[1]) : undefined;
}

type PrincipalLink = { title?: string; href?: string };

export function toPrincipalRef(
  link: PrincipalLink | null | undefined,
  options: { fieldWasPresent: boolean },
): PrincipalRef {
  if (!link) return options.fieldWasPresent ? { state: "unknown" } : { state: "unassigned" };
  if (!link.href) return { state: "unknown" };
  const id = idFromHref(link.href);
  if (id === undefined) return { state: "unknown" };
  return { state: "known", id, name: link.title ?? `User ${id}`, href: link.href };
}

export function mapWorkPackage(raw: RawOpenProjectWorkPackage): WorkPackage {
  const statusLabel = raw._links.status?.title;
  const priorityLabel = raw._links.priority?.title;
  const status = mapStatus(statusLabel);
  return {
    id: raw.id,
    subject: raw.subject,
    type: raw._links.type?.title ?? "Unknown",
    status,
    statusLabel: statusLabel ?? status,
    priority: mapPriority(priorityLabel),
    priorityLabel: priorityLabel ?? mapPriority(priorityLabel),
    project: raw._links.project?.title ?? "Unknown",
    projectId: idFromHref(raw._links.project?.href),
    parentId: idFromHref(raw._links.parent?.href),
    parentTitle: raw._links.parent?.title,
    childIds: raw._links.children?.map((child) => idFromHref(child.href)).filter((id): id is number => id !== undefined),
    assignee: raw._links.assignee?.title ?? "Unassigned",
    author: raw._links.author?.title ?? "Unknown",
    principals: {
      currentAssignee: toPrincipalRef(raw._links.assignee, { fieldWasPresent: raw._links.assignee !== undefined }),
      author: toPrincipalRef(raw._links.author, { fieldWasPresent: true }),
      responsible: toPrincipalRef(raw._links.responsible, { fieldWasPresent: true }),
    },
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    closedAt: status === "Closed" ? raw.updatedAt : undefined,
    startDate: raw.startDate ?? '',
    derivedDueDate: raw.derivedDueDate ?? '',
    dueDate: raw.dueDate ?? '',
    customField25: raw.customField25 ?? '',
    percentDone: raw.percentageDone ?? 0,
    spentHours: durationToHours(raw.spentTime),
    estimatedHours: durationToHours(raw.estimatedTime),
    remainingHours: durationToHours(raw.remainingTime),
    derivedEstimatedHours: durationToHours(raw.derivedEstimatedTime),
    derivedRemainingHours: durationToHours(raw.derivedRemainingTime),
  };
}

async function fetchWorkPackagesCollection(
  instanceUrl: string,
  apiToken: string,
  filters: WorkPackageFilter[] = [],
): Promise<WorkPackage[]> {
  const params = new URLSearchParams({
    pageSize: "200",
    filters: JSON.stringify(filters),
  });
  const json = await openProjectGet<HalCollection<RawOpenProjectWorkPackage>>(
    instanceUrl,
    apiToken,
    `/api/v3/work_packages?${params.toString()}`,
  );
  return (json._embedded?.elements ?? []).map(mapWorkPackage);
}

interface RawOpenProjectUser {
  id: number;
  name: string;
  login: string;
  firstName: string;
  lastName: string;
  email: string | null;
  avatar: string | null;
  status: string;
  admin: boolean;
}

function mapUser(raw: RawOpenProjectUser): OpenProjectUser {
  return {
    id: raw.id,
    name: raw.name,
    login: raw.login,
    firstName: raw.firstName,
    lastName: raw.lastName,
    email: raw.email,
    avatar: raw.avatar,
    status: raw.status,
    admin: raw.admin,
  };
}

interface RawOpenProjectProject {
  id: number;
  identifier: string;
  name: string;
  active: boolean;
}

function mapProject(raw: RawOpenProjectProject): OpenProjectProjectSummary {
  return {
    id: raw.id,
    identifier: raw.identifier,
    name: raw.name,
    active: raw.active,
  };
}

interface RawOpenProjectStatus {
  id: number;
  name: string;
  isClosed: boolean;
  color: string | null;
  isDefault: boolean;
  position: number;
}

function mapOpenProjectStatus(raw: RawOpenProjectStatus): OpenProjectStatus {
  return {
    id: raw.id,
    name: raw.name,
    isClosed: raw.isClosed,
    color: raw.color,
    isDefault: raw.isDefault,
    position: raw.position,
  };
}

/** Fetches all work packages from the live instance (no filter). */
export async function fetchWorkPackages(instanceUrl: string, apiToken: string): Promise<WorkPackage[]> {
  return fetchWorkPackagesCollection(instanceUrl, apiToken);
}

/**
 * Fetches every work package assigned to the currently authenticated user, across all pages.
 * One page is not enough: OpenProject sorts by id ascending by default and the assignee filter keeps
 * closed tickets, so a single 200-item page held the user's oldest tickets and dropped the newest.
 */
export async function fetchWorkPackagesForCurrentUser(instanceUrl: string, apiToken: string): Promise<WorkPackage[]> {
  const currentUser = await openProjectGet<RawOpenProjectUser>(instanceUrl, apiToken, "/api/v3/users/me");
  const raw = await fetchProjectCollection<RawOpenProjectWorkPackage>(instanceUrl, apiToken, "/api/v3/work_packages", [
    {
      assignee: {
        operator: "=",
        values: [String(currentUser.id)],
      },
    },
  ]);
  return raw.map(mapWorkPackage);
}

/** Fetches every visible work package in one project, regardless of assignee. */
export async function fetchWorkPackagesForProject(
  instanceUrl: string,
  apiToken: string,
  projectId: number,
): Promise<WorkPackage[]> {
  const raw = await fetchProjectCollection<RawOpenProjectWorkPackage>(instanceUrl, apiToken, "/api/v3/work_packages", [
    { project: { operator: "=", values: [String(projectId)] } },
  ]);
  return raw.map(mapWorkPackage);
}

const CHUNK_FETCH_CONCURRENCY = 4;

/**
 * Progressive variant of {@link fetchWorkPackagesForProject}, added for the streaming PM report
 * endpoint. Thin OpenProject adapter over the generic `fetchAllPages` (see `core/streaming`): it only
 * says HOW to fetch one page; paging, bounded concurrency (`CHUNK_FETCH_CONCURRENCY`), `onChunk`
 * callbacks and abort handling live in the generic helper. `fetchProjectCollection` /
 * `fetchWorkPackagesForProject` stay untouched for the existing (non-streaming) consumers.
 */
export async function fetchWorkPackagesForProjectChunked(
  instanceUrl: string,
  apiToken: string,
  projectId: number,
  onChunk: (newElements: WorkPackage[], receivedCount: number, total: number) => void | Promise<void>,
  signal?: AbortSignal,
): Promise<WorkPackage[]> {
  const path = "/api/v3/work_packages";
  const filters: WorkPackageFilter[] = [{ project: { operator: "=", values: [String(projectId)] } }];

  return fetchAllPages<WorkPackage>({
    pageSize: PROJECT_COLLECTION_PAGE_SIZE,
    concurrency: CHUNK_FETCH_CONCURRENCY,
    signal,
    onChunk,
    fetchPage: async (page, pageSignal) => {
      const json = await openProjectGet<HalCollection<RawOpenProjectWorkPackage>>(
        instanceUrl,
        apiToken,
        projectCollectionPageUrl(path, filters, page),
        pageSignal,
      );
      return { items: (json._embedded?.elements ?? []).map(mapWorkPackage), total: json.total };
    },
  });
}

interface RawOpenProjectMembership {
  _links: {
    principal: { href?: string; title?: string };
  };
}

/** Fetches direct user memberships for a project; group principals are deliberately excluded. */
export async function fetchProjectMembers(
  instanceUrl: string,
  apiToken: string,
  projectId: number,
): Promise<OpenProjectProjectMember[]> {
  const memberships = await fetchProjectCollection<RawOpenProjectMembership>(
    instanceUrl,
    apiToken,
    "/api/v3/memberships",
    [{ project: { operator: "=", values: [String(projectId)] } }],
  );
  const members = new Map<number, OpenProjectProjectMember>();

  for (const membership of memberships) {
    const href = membership._links.principal.href;
    if (!href?.includes("/api/v3/users/")) continue;

    const id = idFromHref(href);
    if (id === undefined) continue;
    members.set(id, { id, name: membership._links.principal.title ?? `User ${id}` });
  }

  return Array.from(members.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/** Fetches the currently authenticated user. */
export async function fetchCurrentUser(instanceUrl: string, apiToken: string): Promise<OpenProjectUser> {
  const raw = await openProjectGet<RawOpenProjectUser>(instanceUrl, apiToken, "/api/v3/users/me");
  return mapUser(raw);
}

/**
 * Fetches the projects a given user is a member of, using OpenProject's `principal`
 * filter on the `/projects` collection endpoint:
 * `filters=[{"principal":{"operator":"=","values":["<userId>"]}}]`
 */
export async function fetchProjectsForUser(
  instanceUrl: string,
  apiToken: string,
  userId: number,
): Promise<OpenProjectProjectSummary[]> {
  const filters = encodeURIComponent(JSON.stringify([{ principal: { operator: "=", values: [String(userId)] } }]));
  const json = await openProjectGet<HalCollection<RawOpenProjectProject>>(
    instanceUrl,
    apiToken,
    `/api/v3/projects?filters=${filters}&pageSize=200`,
  );
  return (json._embedded?.elements ?? []).map(mapProject);
}

/** Fetches all work package statuses configured on the live instance. */
export async function fetchStatuses(instanceUrl: string, apiToken: string): Promise<OpenProjectStatus[]> {
  const json = await openProjectGet<HalCollection<RawOpenProjectStatus>>(instanceUrl, apiToken, "/api/v3/statuses");
  return (json._embedded?.elements ?? []).map(mapOpenProjectStatus);
}

export interface RawActivity {
  createdAt: string;
  details?: { raw?: string }[];
  id?: number;
  version?: number;
  _links?: { user?: PrincipalLink | null };
  user?: PrincipalLink | null;
}

export type ActivityFetchResult =
  | { status: "ok"; activities: RawActivity[] }
  | { status: "denied"; activities: [] }
  | { status: "failed"; activities: [] }
  | { status: "aborted"; activities: [] };

export async function fetchActivitiesForWorkPackage(instanceUrl: string, token: string, wpId: number, signal?: AbortSignal): Promise<ActivityFetchResult> {
  try {
    const response = await fetch(`${instanceUrl.replace(/\/$/, "")}/api/v3/work_packages/${wpId}/activities`, {
      headers: { Authorization: `Basic ${Buffer.from(`apikey:${token}`).toString("base64")}`, "Content-Type": "application/json" },
      cache: "no-store", signal,
    });
    if (response.status === 403 || response.status === 404) return { status: "denied", activities: [] };
    if (!response.ok) throw new Error(`OpenProject activities request failed: ${response.status}`);
    const body = await response.json() as { _embedded?: { elements?: RawActivity[] }; elements?: RawActivity[] };
    return { status: "ok", activities: body._embedded?.elements ?? body.elements ?? [] };
  } catch (error) {
    if (signal?.aborted) return { status: "aborted", activities: [] };
    throw error;
  }
}

function activityActor(activity: RawActivity): PrincipalRef {
  const link = activity._links?.user ?? activity.user;
  if (!link?.href) return { state: "unknown" };
  const id = idFromHref(link.href);
  return id === undefined ? { state: "unknown" } : {
    state: "known",
    id,
    name: link.title ?? `User ${id}`,
    href: link.href,
  };
}

function normalizedEvent(
  activity: RawActivity,
  wpId: number,
  mappingVersion: string,
  kind: EventKind,
  before: string | null,
  after: string | null,
  deadlineField?: "releaseDev" | "dueDate",
  deadlineUncertain = false,
): NormalizedEvent | undefined {
  if (activity.id === undefined || activity.version === undefined) return undefined;
  return {
    activityId: activity.id,
    version: activity.version,
    wpId,
    occurredAt: activity.createdAt,
    kind,
    before,
    after,
    actor: activityActor(activity),
    provenance: { source: "activity-raw-text", mappingVersion },
    ...(deadlineField ? { deadlineField } : {}),
    ...(deadlineUncertain ? { deadlineUncertain: true } : {}),
  };
}

function parseActivityDate(value: string): string | null {
  const match = value.trim().match(/^(\d{2}) ([A-Za-z]{3}) (\d{4})$/);
  if (!match) return null;
  const months: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
  const month = months[match[2].toLowerCase()];
  return month ? `${match[3]}-${month}-${match[1]}` : null;
}

function parsedActivity(
  activity: RawActivity,
  wpId: number,
  knownStatuses: Set<string>,
  mappingVersion: string,
): { event?: NormalizedEvent; diagnostics: CoverageDiagnostic[] } {
  const diagnostics: CoverageDiagnostic[] = [];
  const details = (activity.details ?? []).map((detail) => detail.raw?.replace(/[*_]/g, "").trim()).filter(Boolean) as string[];
  const text = details.find(Boolean);
  let kind: EventKind = "other";
  let before: string | null = null;
  let after: string | null = null;
  let deadlineField: "releaseDev" | "dueDate" | undefined;
  let deadlineUncertain = false;
  let recognized = false;

  if (text) {
    let match = text.match(/^Status set to (.+)$/i);
    if (match) { kind = "status"; after = match[1]; recognized = true; }
    if (!match) {
      match = text.match(/^Status changed from (.+) to (.+)$/i);
      if (match) { kind = "status"; before = match[1]; after = match[2]; recognized = true; }
    }
    if (!match) {
      match = text.match(/^Assignee set to (.+)$/i);
      if (match) { kind = "assignee"; after = match[1]; recognized = true; }
    }
    if (!match) {
      match = text.match(/^Assignee changed from (.+) to (.+)$/i);
      if (match) { kind = "assignee"; before = match[1]; after = match[2]; recognized = true; }
    }
    if (!match) {
      match = text.match(/^Assignee deleted \((.+)\)$/i);
      if (match) { kind = "assignee"; before = match[1]; recognized = true; }
    }
    if (!match) {
      match = text.match(/^(Release Dev|Finish date) set to (\d{2} [A-Za-z]{3} \d{4})$/i);
      if (match) { kind = "deadline"; deadlineField = match[1].toLowerCase() === "release dev" ? "releaseDev" : "dueDate"; after = parseActivityDate(match[2]); recognized = Boolean(after); }
    }
    if (!match) {
      match = text.match(/^(Release Dev|Finish date) changed from (\d{2} [A-Za-z]{3} \d{4}) to (\d{2} [A-Za-z]{3} \d{4})$/i);
      if (match) { kind = "deadline"; deadlineField = match[1].toLowerCase() === "release dev" ? "releaseDev" : "dueDate"; before = parseActivityDate(match[2]); after = parseActivityDate(match[3]); recognized = Boolean(before && after); }
    }
    if (!match) {
      match = text.match(/^(Release Dev|Finish date) deleted(?: \((\d{2} [A-Za-z]{3} \d{4})\))?$/i);
      if (match) { kind = "deadline"; deadlineField = match[1].toLowerCase() === "release dev" ? "releaseDev" : "dueDate"; before = match[2] ? parseActivityDate(match[2]) : null; deadlineUncertain = true; recognized = true; }
    }
    if (!match && /^Dates changed by changes to related #\d+$/i.test(text)) {
      kind = "deadline"; deadlineUncertain = true; recognized = true;
    }
  } else if (details.length === 0) {
    kind = "comment";
    recognized = true;
  }

  if (kind === "status") {
    for (const value of [before, after]) {
      if (value && !knownStatuses.has(value.toLowerCase())) {
        diagnostics.push({ kind: "unmapped-status", wpId, detail: `status name is not mapped: ${value}` });
      }
    }
  }
  if (!recognized) {
    kind = "other";
    diagnostics.push({
      kind: /[^\x00-\x7F]/.test(text ?? "") ? "unsupported-locale" : "unparsed-activity",
      wpId,
      detail: "activity detail could not be parsed",
    });
  }
  const event = normalizedEvent(activity, wpId, mappingVersion, kind, before, after, deadlineField, deadlineUncertain);
  if (!event) diagnostics.push({ kind: "unparsed-activity", wpId, detail: "activity is missing id or version" });
  return { event, diagnostics };
}

export function normalizeActivities(
  activities: RawActivity[],
  knownStatusNames: string[],
  wpId: number,
  mappingVersion: string,
): NormalizationResult {
  const knownStatuses = new Set(knownStatusNames.map((name) => name.toLowerCase()));
  const diagnostics: CoverageDiagnostic[] = [];
  const seen = new Set<number>();
  const parsed: NormalizedEvent[] = [];
  for (const activity of activities) {
    if (activity.id !== undefined && seen.has(activity.id)) {
      diagnostics.push({ kind: "duplicate-dropped", wpId, detail: `duplicate activity ${activity.id} dropped` });
      continue;
    }
    if (activity.id !== undefined) seen.add(activity.id);
    const details = activity.details?.length ? activity.details : [undefined];
    for (const detail of details) {
      const detailActivity = detail ? { ...activity, details: [detail] } : { ...activity, details: [] };
      const result = parsedActivity(detailActivity, wpId, knownStatuses, mappingVersion);
      diagnostics.push(...result.diagnostics);
      if (result.event) parsed.push(result.event);
    }
  }
  parsed.sort((a, b) => a.wpId - b.wpId || a.version - b.version || a.activityId - b.activityId);
  if (parsed.length && parsed[0].version !== 1) {
    diagnostics.push({ kind: "missing-initial-state", wpId, detail: `earliest kept version is ${parsed[0].version}` });
  }
  for (let index = 1; index < parsed.length; index++) {
    if (parsed[index].version > parsed[index - 1].version + 1) {
      diagnostics.push({ kind: "version-gap", wpId, detail: `version ${parsed[index - 1].version} missing between ${parsed[index - 1].version} and ${parsed[index].version}` });
    }
  }
  return { events: parsed, diagnostics };
}

export function parseStatusTransitions(activities: RawActivity[], knownStatusNames: string[]): import("@/core/domain/types").StatusTransition[] | null {
  const known = new Set(knownStatusNames.map((name) => name.toLowerCase()));
  const transitions: import("@/core/domain/types").StatusTransition[] = [];
  for (const activity of activities) for (const detail of activity.details ?? []) {
    const text = detail.raw?.replace(/[*_]/g, "").trim();
    if (!text) continue;
    const set = text.match(/^Status set to (.+)$/i);
    if (set && known.has(set[1].toLowerCase())) { transitions.push({ at: activity.createdAt, status: set[1] }); continue; }
    const prefix = "Status changed from ";
    if (!text.startsWith(prefix)) continue;
    const value = text.slice(prefix.length);
    for (let index = value.indexOf(" to "); index >= 0; index = value.indexOf(" to ", index + 4)) {
      const from = value.slice(0, index); const to = value.slice(index + 4);
      if (known.has(from.toLowerCase()) && known.has(to.toLowerCase())) { transitions.push({ at: activity.createdAt, status: to }); break; }
    }
  }
  return transitions.length ? transitions.sort((a, b) => a.at.localeCompare(b.at)) : null;
}
