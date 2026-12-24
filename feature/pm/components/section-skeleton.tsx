/**
 * Placeholder for a report card while its stream has nothing to show yet. It keeps the card's
 * outline (title, description, body shape), so the page does not jump when the real card arrives,
 * and never shows zeros that would read as "no tickets".
 */
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/core/utils";

export type SectionSkeletonBody = "stat" | "rows" | "bars" | "chart" | "panels";

function Body({ body, rows }: Readonly<{ body: SectionSkeletonBody; rows: number }>) {
  switch (body) {
    case "stat":
      return (
        <div className="section-skeleton__stat space-y-2">
          <Skeleton className="h-8 w-16" />
          <Skeleton className="h-3 w-32" />
        </div>
      );
    case "rows":
      return (
        <div className="section-skeleton__rows space-y-2">
          <Skeleton className="h-8 w-full" />
          {Array.from({ length: rows }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      );
    case "bars":
      return (
        <div className="section-skeleton__bars space-y-3">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="flex items-center gap-3">
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <Skeleton className="h-3 w-24 shrink-0" />
              <Skeleton className="h-3" style={{ width: `${70 - index * 12}%` }} />
            </div>
          ))}
        </div>
      );
    case "panels":
      return (
        <div className="section-skeleton__panels grid gap-3 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="space-y-2 rounded-lg border p-3">
              <Skeleton className="h-4 w-20" />
              {Array.from({ length: rows }).map((__, row) => (
                <Skeleton key={row} className="h-6 w-full" />
              ))}
            </div>
          ))}
        </div>
      );
    case "chart":
    default:
      return <Skeleton className="section-skeleton__chart h-64 w-full" />;
  }
}

export function SectionSkeleton({
  body = "chart",
  rows = 4,
  className,
  label = "Loading",
}: Readonly<{ body?: SectionSkeletonBody; rows?: number; className?: string; label?: string }>) {
  return (
    <Card className={cn("section-skeleton", className)} aria-busy="true" aria-label={label}>
      <CardHeader className="section-skeleton__header space-y-2">
        <Skeleton className="h-4 w-40" />
        {body !== "stat" && <Skeleton className="h-3 w-2/3" />}
      </CardHeader>
      <CardContent className="section-skeleton__content">
        <Body body={body} rows={rows} />
      </CardContent>
    </Card>
  );
}
