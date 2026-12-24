/**
 * Page-level notices shared by the PM reports (Overview, Flow, Quality, Daily, Member detail).
 */
import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/core/utils";

/** Shown instead of a report that needs one project (or Manager mode) before it can load. */
export function ReportNotice({ title, children, className }: Readonly<{ title?: string; children: ReactNode; className?: string }>) {
  return (
    <Card className={cn("report-notice", className)}>
      {title ? (
        <CardHeader className="report-notice__header">
          <CardTitle className="report-notice__title text-sm font-medium">{title}</CardTitle>
        </CardHeader>
      ) : null}
      <CardContent className={cn("report-notice__message text-sm text-muted-foreground", !title && "pt-6")} role="status">
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * Amber banner when the report has tickets but no status history (dummy data, or history could not
 * be read). `children` says which numbers need history, so a zero is not read as "no problems".
 */
export function HistoryUnavailableNotice({ children, className }: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <div
      role="status"
      className={cn(
        "history-unavailable-notice flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="flex flex-col gap-0.5">
        <span className="font-medium">Status history is unavailable</span>
        <span className="text-xs opacity-90">{children}</span>
      </div>
    </div>
  );
}
