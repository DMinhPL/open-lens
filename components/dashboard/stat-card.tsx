import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/core/utils";
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  className?: string;
  /** Short scope or formula line under the value (population, numerator/denominator). */
  description?: string;
}

export function StatCard({ title, value, icon: Icon, className, description }: StatCardProps) {
  return (
    <Card className={cn("stat-card", className)}>
      <CardHeader className="stat-card__header flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="stat-card__title text-sm font-medium text-muted-foreground">{title}</CardTitle>
        <Icon className="stat-card__icon size-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="stat-card__value font-number text-2xl font-bold">{value}</div>
        {description ? <p className="stat-card__description mt-1 text-xs text-muted-foreground">{description}</p> : null}
      </CardContent>
    </Card>
  );
}
