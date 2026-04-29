import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface KPICardProps {
  label: string;
  value: ReactNode;
  delta?: { value: string; positive?: boolean };
  onClick?: () => void;
  loading?: boolean;
  icon?: ReactNode;
  className?: string;
}

export function KPICard({ label, value, delta, onClick, loading, icon, className }: KPICardProps) {
  if (loading) {
    return (
      <Card className={className}><CardContent className="p-5">
        <Skeleton className="h-3 w-20 mb-3" />
        <Skeleton className="h-9 w-24 mb-2" />
        <Skeleton className="h-3 w-16" />
      </CardContent></Card>
    );
  }
  return (
    <Card
      className={cn("transition-shadow", onClick && "cursor-pointer hover:shadow-md", className)}
      onClick={onClick}
    >
      <CardContent className="p-5 gap-5 flex flex-col">
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">{label}</span>
          {icon}
        </div>
        <div className="text-4xl tabular-nums tracking-tight leading-none font-semibold text-foreground">
          {value}
        </div>
        {delta && (
          <div className={cn("text-xs font-medium tabular-nums", delta.positive ? "text-emerald-600" : "text-red-500")}>
            {delta.value}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
