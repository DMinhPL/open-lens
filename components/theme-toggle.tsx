"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/core/utils";

/**
 * Light/dark toggle. `icon` (default) is a plain icon button; `switch` is a mechanical slide switch
 * with the sun and moon stamped at either end, used in the topbar's control console.
 */
export function ThemeToggle({
  variant = "icon",
}: Readonly<{ variant?: "icon" | "switch" }>) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resolvedTheme is only known client-side post-mount
    setMounted(true);
  }, []);

  const isDark = resolvedTheme === "dark";

  if (variant === "switch") {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={mounted ? isDark : undefined}
        aria-label="Dark mode"
        disabled={!mounted}
        onClick={() => setTheme(isDark ? "light" : "dark")}
        className="theme-toggle theme-toggle--switch relative grid h-8 w-14 grid-cols-2 place-items-center rounded-md border border-border/70 bg-muted/70 text-muted-foreground shadow-[inset_0_1px_3px_rgb(0_0_0/0.25)] outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-60"
      >
        <Sun
          aria-hidden
          className="theme-toggle__mark theme-toggle__mark--sun size-3.5"
        />
        <Moon
          aria-hidden
          className="theme-toggle__mark theme-toggle__mark--moon size-3.5"
        />
        <span
          aria-hidden
          className={cn(
            "theme-toggle__knob absolute inset-y-[3px] left-[3px] grid w-[calc(50%-3px)] place-items-center rounded-[5px] border border-border bg-background text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_2px_rgb(0_0_0/0.3)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none dark:bg-input",
            mounted && isDark && "theme-toggle__knob--dark translate-x-full",
            !mounted && "invisible",
          )}
        >
          {isDark ? (
            <Moon className="theme-toggle__knob-icon size-3.5" />
          ) : (
            <Sun className="theme-toggle__knob-icon size-3.5" />
          )}
        </span>
      </button>
    );
  }

  if (!mounted) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="theme-toggle theme-toggle--icon size-8"
        disabled
        aria-hidden
      />
    );
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      className="theme-toggle theme-toggle--icon size-8"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun className="theme-toggle__icon size-4" /> : <Moon className="theme-toggle__icon size-4" />}
    </Button>
  );
}
