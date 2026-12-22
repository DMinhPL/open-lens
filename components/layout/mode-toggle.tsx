"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/core/utils";
import { useMode, type AppMode } from "@/core/mode-context";

const MODE_HOME: Record<AppMode, string> = {
  member: "/dashboard",
  manager: "/pm",
};

const MODE_OPTIONS: { value: AppMode; label: string }[] = [
  { value: "member", label: "My work" },
  { value: "manager", label: "Team" },
];

/**
 * Switches between the single-user "My work" experience and the "Team" (Project Manager
 * overview) experience, navigating to that mode's home page so the switch takes effect
 * immediately regardless of which page it's toggled from.
 *
 * Drawn as a two-position rocker: a recessed track with a raised knob that slides (with a small
 * overshoot) onto the selected side.
 */
export function ModeToggle() {
  const { mode, setMode } = useMode();
  const router = useRouter();

  function handleChange(next: AppMode) {
    if (next === mode) return;
    setMode(next);
    router.push(MODE_HOME[next]);
  }

  return (
    <div
      role="radiogroup"
      aria-label="Workspace mode"
      // Radio-group keyboard pattern: arrows move the selection (the old Tabs control did the same).
      onKeyDown={(event) => {
        if (
          !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
            event.key,
          )
        )
          return;
        event.preventDefault();
        const next = MODE_OPTIONS.find((option) => option.value !== mode)!;
        handleChange(next.value);
        event.currentTarget
          .querySelector<HTMLButtonElement>(`[data-mode="${next.value}"]`)
          ?.focus();
      }}
      className="mode-toggle relative grid h-8 grid-cols-2 rounded-md border border-border/70 bg-muted/70 p-[3px] shadow-[inset_0_1px_3px_rgb(0_0_0/0.25)]"
    >
      <span
        aria-hidden
        className={cn(
          "mode-toggle__knob absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] rounded-[5px] border border-border bg-background shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(0_0_0/0.3)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none dark:bg-input",
          mode === "manager" && "mode-toggle__knob--manager translate-x-full",
        )}
      />
      {MODE_OPTIONS.map((option) => {
        const selected = option.value === mode;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-mode={option.value}
            tabIndex={selected ? 0 : -1}
            onClick={() => handleChange(option.value)}
            className={cn(
              "mode-toggle__option relative z-10 flex items-center justify-center gap-1.5 rounded-[5px] px-2.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              selected
                ? "mode-toggle__option--selected text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "mode-toggle__led size-1.5 rounded-full transition-colors",
                selected
                  ? "mode-toggle__led--on bg-primary shadow-[0_0_6px] shadow-primary"
                  : "bg-foreground/15",
              )}
            />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
