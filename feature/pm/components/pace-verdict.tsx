/**
 * "Are we keeping up?" for a balance card: how much was finished compared with how much arrived.
 * Flow balance (completed ÷ arrived) and Quality bug balance (resolved ÷ created) use the same
 * bands, so both cards always agree on what "keeping pace" means.
 */
import { Minus, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/core/utils";

/** Finished at least 90% of what arrived: keeping pace. */
export const KEEPING_PACE_MIN = 0.9;
/** Finished at least 110% of what arrived: the backlog is shrinking. */
export const DRAINING_MIN = 1.1;

export interface PaceVerdict {
  label: string;
  detail: string;
  tone: string;
  Icon: LucideIcon;
}

export interface PaceWording {
  /** Verdict label when the backlog shrinks, e.g. "Reducing backlog". */
  reducing: string;
  /** Detail when nothing arrived, e.g. "Nothing new arrived". */
  nothingArrived: string;
  /** Detail for a rate, e.g. (p) => `Completed ${p}% of what arrived`. */
  rate: (percent: number) => string;
}

/** Null when nothing arrived and nothing was finished: there is no pace to judge. */
export function paceVerdict(arrived: number, finished: number, wording: PaceWording): PaceVerdict | null {
  if (arrived === 0 && finished === 0) return null;
  const rate = arrived === 0 ? Infinity : finished / arrived;
  const detail = arrived === 0 ? wording.nothingArrived : wording.rate(Math.round(rate * 100));
  if (rate >= DRAINING_MIN)
    return { label: wording.reducing, detail, tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", Icon: TrendingDown };
  if (rate >= KEEPING_PACE_MIN)
    return { label: "Keeping pace", detail, tone: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300", Icon: Minus };
  return { label: "Falling behind", detail, tone: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300", Icon: TrendingUp };
}

export function PaceVerdictBadge({ verdict, className }: Readonly<{ verdict: PaceVerdict; className?: string }>) {
  return (
    <Badge variant="outline" className={cn("pace-verdict h-auto gap-1.5 px-2.5 py-1 text-xs", verdict.tone, className)} title={verdict.detail}>
      <verdict.Icon className="size-3.5" aria-hidden />
      <span className="font-semibold">{verdict.label}</span>
      <span className="font-normal opacity-80">· {verdict.detail}</span>
    </Badge>
  );
}
