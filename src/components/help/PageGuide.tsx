import { useEffect, useState } from "react";
import { Lightbulb, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import type { HelpEntry } from "./helpContent";

interface PageGuideProps {
  /** Identificador único pra lembrar dismiss no localStorage */
  id: string;
  entry: HelpEntry;
}

/**
 * Card didático no topo da página. Dismissable; lembra preferência por id.
 */
export default function PageGuide({ id, entry }: PageGuideProps) {
  const storageKey = `pageguide:dismissed:${id}`;
  const [hidden, setHidden] = useState<boolean>(true);

  useEffect(() => {
    setHidden(localStorage.getItem(storageKey) === "1");
  }, [storageKey]);

  if (hidden) return null;

  const dismiss = () => {
    localStorage.setItem(storageKey, "1");
    setHidden(true);
  };

  return (
    <div className="relative rounded-2xl border border-primary/20 bg-primary/5 p-4 mb-6">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-primary/15 text-primary shrink-0">
          <Lightbulb size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-sm text-foreground mb-1">
            Como usar — {entry.title}
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed">{entry.short}</p>
          {entry.steps && entry.steps.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground list-disc pl-5">
              {entry.steps.slice(0, 4).map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
          {(entry.tips?.length || (entry.steps?.length || 0) > 4) && (
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="link" className="h-auto p-0 mt-2 text-primary text-sm">
                  Ver tutorial completo →
                </Button>
              </SheetTrigger>
              <SheetContent className="overflow-y-auto">
                <div className="space-y-4 pt-6">
                  <h2 className="text-lg font-bold">{entry.title}</h2>
                  <p className="text-sm text-muted-foreground">{entry.short}</p>
                  {entry.steps && (
                    <div>
                      <h3 className="font-semibold text-sm mb-2">Passo a passo</h3>
                      <ol className="space-y-2 text-sm list-decimal pl-5">
                        {entry.steps.map((s, i) => <li key={i}>{s}</li>)}
                      </ol>
                    </div>
                  )}
                  {entry.tips && (
                    <div>
                      <h3 className="font-semibold text-sm mb-2">Dicas</h3>
                      <ul className="space-y-2 text-sm list-disc pl-5 text-muted-foreground">
                        {entry.tips.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
          onClick={dismiss}
          title="Esconder este guia"
        >
          <X size={14} />
        </Button>
      </div>
    </div>
  );
}
