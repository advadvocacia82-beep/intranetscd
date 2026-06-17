import { HelpCircle } from "lucide-react";

/**
 * Pequeno ícone com tooltip nativo do navegador.
 * Uso: <HelpTip text="O que é este campo" />
 * Idempotente — não exige TooltipProvider.
 */
export default function HelpTip({ text, className }: { text: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={text}
      title={text}
      className={`inline-flex cursor-help text-muted-foreground hover:text-foreground transition-colors ${className ?? ""}`}
    >
      <HelpCircle className="h-3.5 w-3.5" />
    </span>
  );
}
