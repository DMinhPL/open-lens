"use client";

import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { APP_MODE_COOKIE, APP_MODE_KEY, AppMode, parseAppMode } from "@/core/mode-cookie";

export type { AppMode } from "@/core/mode-cookie";
export { APP_MODE_KEY } from "@/core/mode-cookie";

interface ModeContextValue {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
}

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

const ModeContext = createContext<ModeContextValue | null>(null);

function hasModeCookie() {
  return document.cookie.split("; ").some((c) => c.startsWith(`${APP_MODE_COOKIE}=`));
}

function writeModeCookie(mode: AppMode) {
  document.cookie = `${APP_MODE_COOKIE}=${mode}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
}

/**
 * Tracks whether the app is showing the single-user "member" experience (Dashboard/Tickets/
 * Gantt/Workload, all scoped to the signed-in OpenProject account) or the "manager" experience
 * (Team Overview, aggregating every assignee's tasks/bugs for a selected project).
 *
 * Deliberately its own context rather than a `FiltersProvider` field: mode is pure UI-navigation
 * state, not server data, and keeping it separate lets the manager experience stay decoupled from
 * the single-user feature modules it sits alongside.
 *
 * The mode lives in a cookie so the server layout can pass it in as `initialMode`: server HTML
 * and the first client render then agree, avoiding a hydration mismatch (and a nav flash) in the
 * Suspense-wrapped subtree below this provider.
 */
export function ModeProvider({ initialMode, children }: { initialMode: AppMode; children: ReactNode }) {
  const [mode, setModeState] = useState<AppMode>(initialMode);

  useEffect(() => {
    // One-time migration from the old localStorage-only storage: carry the saved mode over to the cookie.
    if (hasModeCookie()) return;
    const stored = parseAppMode(window.localStorage.getItem(APP_MODE_KEY));
    writeModeCookie(stored ?? initialMode);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored && stored !== initialMode) setModeState(stored);
  }, [initialMode]);

  function setMode(next: AppMode) {
    setModeState(next);
    writeModeCookie(next);
    window.localStorage.setItem(APP_MODE_KEY, next);
  }

  return <ModeContext.Provider value={{ mode, setMode }}>{children}</ModeContext.Provider>;
}

export function useMode() {
  const ctx = useContext(ModeContext);
  if (!ctx) throw new Error("useMode must be used within a ModeProvider");
  return ctx;
}
