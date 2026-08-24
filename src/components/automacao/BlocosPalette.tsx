import { useDraggable } from "@dnd-kit/core";
import * as Icons from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { BLOCOS_DISPONIVEIS, GRUPOS_BLOCOS, type BlocoMeta } from "@/lib/automacao/graph";

function IconeBloco({ nome, className }: { nome: string; className?: string }) {
  const Icone = (Icons as unknown as Record<string, Icons.LucideIcon>)[nome] ?? Icons.Square;
  return <Icone className={className} />;
}

interface ItemProps {
  bloco: BlocoMeta;
  onAdicionar: (bloco: BlocoMeta) => void;
  desabilitado?: boolean;
}

function ItemPalette({ bloco, onAdicionar, desabilitado }: ItemProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `palette-${bloco.tipo}-${bloco.evento ?? "base"}`,
    data: { bloco },
    disabled: desabilitado,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      disabled={desabilitado}
      onClick={() => !desabilitado && onAdicionar(bloco)}
      title={desabilitado ? "O fluxo já tem um ponto de partida." : bloco.descricao}
      className={cn(
        "w-full rounded-lg border bg-card px-3 py-2 text-left transition-colors",
        "hover:border-primary/60 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isDragging && "opacity-50",
        desabilitado && "cursor-not-allowed opacity-50 hover:border-border hover:bg-card",
      )}
    >
      <span className="flex items-start gap-2">
        <IconeBloco nome={bloco.icone} className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{bloco.rotulo}</span>
          <span className="block text-xs leading-snug text-muted-foreground">
            {bloco.descricao}
          </span>
        </span>
      </span>
    </button>
  );
}

interface Props {
  onAdicionar: (bloco: BlocoMeta) => void;
  jaTemGatilho: boolean;
}

export function BlocosPalette({ onAdicionar, jaTemGatilho }: Props) {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <CardContent className="space-y-4 overflow-y-auto p-3">
        <p className="text-xs text-muted-foreground">
          Clique para adicionar ao final do desenho, ou arraste para o lugar que quiser.
        </p>
        {GRUPOS_BLOCOS.map((grupo) => {
          const itens = BLOCOS_DISPONIVEIS.filter((b) => b.grupo === grupo);
          if (!itens.length) return null;
          return (
            <div key={grupo} className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {grupo}
              </p>
              <div className="space-y-2">
                {itens.map((b) => (
                  <ItemPalette
                    key={`${b.tipo}-${b.evento ?? "base"}`}
                    bloco={b}
                    onAdicionar={onAdicionar}
                    desabilitado={b.tipo === "gatilho" && jaTemGatilho}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

export { IconeBloco };
