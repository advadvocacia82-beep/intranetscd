import { HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  intro: string;
  steps?: string[];      // texto livre, pode conter "1." "PASSO 1" etc.
  examples?: string[];   // exemplos práticos
  tip?: string;          // dica final
  size?: "sm" | "icon";
  label?: string;        // default "Como usar?"
  className?: string;
}

/**
 * Botão laranja "Como usar?" com Dialog didático.
 * Padrão Onda 1/2 — usado em todas as telas do módulo WhatsApp.
 */
export default function WhatsAppHelpButton({
  title, intro, steps = [], examples = [], tip,
  size = "sm", label = "Como usar?", className,
}: Props) {
  const isIcon = size === "icon";
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          size={isIcon ? "icon" : "sm"}
          className={cn(
            "bg-orange-500 hover:bg-orange-600 text-white border-0 shadow-sm gap-1.5",
            isIcon ? "h-7 w-7" : "h-8 px-3 text-xs font-semibold rounded-lg",
            className
          )}
          title={label}
        >
          <HelpCircle size={isIcon ? 14 : 14} />
          {!isIcon && <span>{label}</span>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <span className="inline-flex items-center justify-center h-7 w-7 rounded-lg bg-orange-500/15 text-orange-500">
              <HelpCircle size={16} />
            </span>
            {title}
          </DialogTitle>
          <DialogDescription className="sr-only">Guia rápido</DialogDescription>
        </DialogHeader>
        <ScrollArea className="flex-1 pr-3">
          <div className="space-y-4 text-sm leading-relaxed">
            <p className="text-foreground/90 whitespace-pre-line">{intro}</p>

            {steps.length > 0 && (
              <div>
                <h4 className="font-semibold text-foreground mb-2">Passo a passo</h4>
                <ol className="space-y-2 list-decimal pl-5 text-foreground/90">
                  {steps.map((s, i) => (
                    <li key={i} className="whitespace-pre-line">{s}</li>
                  ))}
                </ol>
              </div>
            )}

            {examples.length > 0 && (
              <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-3">
                <h4 className="font-semibold text-foreground mb-2">Exemplos prontos</h4>
                <ul className="space-y-1.5 list-disc pl-5 text-foreground/90">
                  {examples.map((e, i) => (
                    <li key={i} className="whitespace-pre-line">{e}</li>
                  ))}
                </ul>
              </div>
            )}

            {tip && (
              <div className="rounded-xl bg-muted/60 border border-border p-3">
                <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-1">
                  Dica
                </p>
                <p className="text-foreground/90 whitespace-pre-line">{tip}</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
