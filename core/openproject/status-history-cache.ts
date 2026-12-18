import type { StatusTransition } from "@/core/domain/types";
import type { NormalizationResult } from "@/core/domain/normalized-event";

const MAX_ENTRIES = 20_000;
const entries = new Map<string, { updatedAt: string; transitions: StatusTransition[]; normalized?: NormalizationResult }>();

function cacheKey(instanceUrl: string, userKey: string, id: number) { return `${instanceUrl}#${userKey}#${id}`; }

export function getCachedStatusHistory(instanceUrl: string, userKey: string, id: number, updatedAt: string) {
  return getCachedStatusHistoryEntry(instanceUrl, userKey, id, updatedAt)?.transitions;
}

export function getCachedStatusHistoryEntry(instanceUrl: string, userKey: string, id: number, updatedAt: string) {
  const entry = entries.get(cacheKey(instanceUrl, userKey, id));
  return entry?.updatedAt === updatedAt ? entry : undefined;
}

export function cacheStatusHistory(instanceUrl: string, userKey: string, id: number, updatedAt: string, transitions: StatusTransition[], normalized?: NormalizationResult) {
  if (entries.size >= MAX_ENTRIES) { const oldest = entries.keys().next().value; if (oldest) entries.delete(oldest); }
  entries.set(cacheKey(instanceUrl, userKey, id), { updatedAt, transitions, normalized });
}
