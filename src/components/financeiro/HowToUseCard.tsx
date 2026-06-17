import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ChevronDown, ChevronRight, Lightbulb } from "lucide-react";

interface Props {
  title?: string;
  bullets: string[];
  defaultOpen?: boolean;
}

/**
 * Card "Como usar" — bullets em linguagem leiga, recolhível.
 * Idempotente, sem dependência externa.
 */
export default function HowToUseCard({ title = "Como usar esta tela", bullets, defaultOpen = true }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className="mb-4 border-primary/20 bg-primary/5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Lightbulb className="h-4 w-4 text-primary" />
          {title}
        </span>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
      </button>
      {open && (
        <ul className="space-y-1.5 px-4 pb-4 text-sm text-muted-foreground">
          {bullets.map((b, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
