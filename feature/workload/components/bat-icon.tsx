import type { SVGProps } from "react";
import { cn } from "@/core/utils";

/** Bat silhouette, wings spread, for the agent-network core. Original drawing on a 24×24 grid, filled with currentColor. */
export function BatIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      className={cn("bat-icon", className)}
      {...props}
    >
      <path
        className="bat-icon__silhouette"
        d="M12 7.6 L11.2 6.4 L10.6 8.3 C9 8.5 7.5 7.8 6.6 6.5 C4.6 7.6 2.6 8.2 1 8 C2.6 9.6 3.2 11.6 3 13.6 C4.2 12.8 5.6 12.9 6.4 14 C7.4 13 8.8 13.4 9.4 14.6 C10.4 14.4 11.4 15.6 12 17.5 C12.6 15.6 13.6 14.4 14.6 14.6 C15.2 13.4 16.6 13 17.6 14 C18.4 12.9 19.8 12.8 21 13.6 C20.8 11.6 21.4 9.6 23 8 C21.4 8.2 19.4 7.6 17.4 6.5 C16.5 7.8 15 8.5 13.4 8.3 L12.8 6.4 Z"
      />
    </svg>
  );
}
