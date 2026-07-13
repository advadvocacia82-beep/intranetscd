import { HelpCircle } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Ícone "?" com popover clicável (funciona em desktop e mobile).
 * Mantém compatibilidade: <HelpTip text="…" />.
 */
export default function HelpTip({ text, className }: { text: string; className?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={text}
          title={text}
          onClick={(e) => e.stopPropagation()}
          className={`inline-flex cursor-pointer text-muted-foreground hover:text-foreground transition-colors ${className ?? ""}`}
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="max-w-xs text-xs leading-relaxed">
        {text}
      </PopoverContent>
    </Popover>
  );
}
