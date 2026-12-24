/**
 * Marks a figure computed from too few tickets to trust (`LOW_CONFIDENCE_SAMPLE_SIZE`).
 * Shown next to medians and P85s on Flow and Quality so the warning looks the same everywhere.
 */
import { Badge } from "@/components/ui/badge";
import { LOW_CONFIDENCE_SAMPLE_SIZE } from "@/core/domain/flow-report";
import { cn } from "@/core/utils";

export function LowSampleBadge({ className }: Readonly<{ className?: string }>) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "low-sample-badge h-auto border-amber-500/30 bg-amber-500/10 px-1.5 py-0 text-[10px] font-normal text-amber-700 dark:text-amber-300",
        className,
      )}
      title={`Fewer than ${LOW_CONFIDENCE_SAMPLE_SIZE} tickets: treat these numbers as a rough hint.`}
    >
      Low sample
    </Badge>
  );
}
