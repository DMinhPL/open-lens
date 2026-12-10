import type { StatusTransition } from "@/core/domain/types";

const MAX_ENTRIES = 20_000;
const entries = new Map<string, { updatedAt: string; transitions: StatusTransition[] }>();

export function getCachedStatusHistory(instanceUrl: string, id: number, updatedAt: string) {
  const entry = entries.get(`${instanceUrl}#${id}`);
  return entry?.updatedAt === updatedAt ? entry.transitions : undefined;
}

export function cacheStatusHistory(instanceUrl: string, id: number, updatedAt: string, transitions: StatusTransition[]) {
  if (entries.size >= MAX_ENTRIES) { const oldest = entries.keys().next().value; if (oldest) entries.delete(oldest); }
  entries.set(`${instanceUrl}#${id}`, { updatedAt, transitions });
}
