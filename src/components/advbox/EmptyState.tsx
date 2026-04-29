import { LucideIcon, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, subtitle, onRetry, retryLabel = "Tentar novamente", action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      {Icon && (
        <div className="w-14 h-14 rounded-2xl bg-muted/50 flex items-center justify-center mb-4">
          <Icon className="w-7 h-7 text-muted-foreground" />
        </div>
      )}
      <h3 className="font-semibold text-foreground text-base mb-1">{title}</h3>
      {subtitle && <p className="text-sm text-muted-foreground max-w-md mb-4">{subtitle}</p>}
      {(onRetry || action) && (
        <div className="flex gap-2 mt-2">
          {onRetry && (
            <Button size="sm" variant="outline" onClick={onRetry}>
              <RotateCcw className="w-3.5 h-3.5 mr-2" /> {retryLabel}
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
