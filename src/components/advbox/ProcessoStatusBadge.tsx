import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type StatusVariant = "outline" | "warning" | "success" | "danger" | "default";

function classify(status?: string | null): { variant: StatusVariant; label: string } {
  const s = (status || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!s) return { variant: "default", label: "—" };
  if (s.includes("suspens")) return { variant: "warning", label: status! };
  if (s.includes("encerr") && (s.includes("favor") || s.includes("ganho") || s.includes("provid"))) return { variant: "success", label: status! };
  if (s.includes("encerr") && (s.includes("desfavor") || s.includes("improc") || s.includes("perd"))) return { variant: "danger", label: status! };
  if (s.includes("ativo") || s.includes("andamento") || s.includes("em curso")) return { variant: "outline", label: status! };
  if (s.includes("encerr") || s.includes("arquiv")) return { variant: "default", label: status! };
  return { variant: "outline", label: status! };
}

export function ProcessoStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const { variant, label } = classify(status);
  const styles: Record<StatusVariant, string> = {
    outline: "border-primary/40 text-primary bg-primary/5",
    warning: "border-amber-400 text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/30",
    success: "border-emerald-400 text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/30",
    danger: "border-red-400 text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-950/30",
    default: "border-muted-foreground/30 text-muted-foreground bg-muted/40",
  };
  return (
    <Badge variant="outline" className={cn("text-[10px] font-medium", styles[variant], className)}>
      {label}
    </Badge>
  );
}
