import { useEffect, useMemo, useRef, useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { AlertTriangle, Maximize2, Minus, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  GAP_Y,
  NODE_H,
  NODE_W,
  iconeDoTipo,
  layoutVertical,
  rotuloTipo,
} from "@/lib/automacao/graph";
import { blocoIncompleto } from "@/lib/automacao/validacao";
import type { FlowGraph } from "@/types/automacao";
import { IconeBloco } from "./BlocosPalette";

interface Props {
  graph: FlowGraph;
  selecionado: string | null;
  onSelecionar: (step_key: string | null) => void;
  onRemover: (step_key: string) => void;
  /** Caminho destacado pela simulação do botão "Testar". */
  caminhoSimulado?: string[];
}

const CORES_TIPO: Record<string, string> = {
  gatilho: "border-primary/50 bg-primary/5",
  criar_tarefa: "border-border bg-card",
  aguardar_conclusao: "border-warning/50 bg-warning/5",
  condicao: "border-info/50 bg-info/5",
  ramificacao: "border-info/50 bg-info/5",
  encerrar: "border-muted-foreground/40 bg-muted/40",
};

export function FlowCanvas({
  graph,
  selecionado,
  onSelecionar,
  onRemover,
  caminhoSimulado = [],
}: Props) {
  const [zoom, setZoom] = useState(1);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { setNodeRef, isOver } = useDroppable({ id: "flow-canvas" });

  const layout = useMemo(() => layoutVertical(graph), [graph]);
  const simulados = useMemo(() => new Set(caminhoSimulado), [caminhoSimulado]);

  const ajustarATela = () => {
    const el = wrapperRef.current;
    if (!el || layout.largura === 0 || layout.altura === 0) return setZoom(1);
    const escala = Math.min(
      (el.clientWidth - 48) / layout.largura,
      (el.clientHeight - 48) / layout.altura,
      1,
    );
    setZoom(Math.max(0.35, Number(escala.toFixed(2))));
  };

  useEffect(() => {
    ajustarATela();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.largura, layout.altura]);

  if (graph.nodes.length === 0) {
    return (
      <div
        ref={setNodeRef}
        className={cn(
          "flex h-full items-center justify-center rounded-xl border border-dashed bg-muted/20 p-8 text-center",
          isOver && "border-primary bg-primary/5",
        )}
      >
        <div className="max-w-sm space-y-2">
          <p className="text-sm font-medium">O desenho está vazio</p>
          <p className="text-sm text-muted-foreground">
            Comece escolhendo um ponto de partida na lista da esquerda, por exemplo "Processo ADVBOX
            criado". Depois vá acrescentando as tarefas na ordem em que acontecem.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border bg-muted/20">
      <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg border bg-card/95 p-1 shadow-sm backdrop-blur">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
          aria-label="Diminuir zoom"
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <span className="w-10 text-center text-xs tabular-nums text-muted-foreground">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
          aria-label="Aumentar zoom"
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 gap-1 px-2 text-xs"
          onClick={ajustarATela}
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Ajustar à tela
        </Button>
      </div>

      <div
        ref={(el) => {
          wrapperRef.current = el;
          setNodeRef(el);
        }}
        className={cn("flex-1 overflow-auto p-6", isOver && "bg-primary/5")}
        onClick={() => onSelecionar(null)}
      >
        <div
          className="relative mx-auto"
          style={{
            width: layout.largura * zoom,
            height: layout.altura * zoom,
          }}
        >
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{ width: layout.largura, height: layout.altura, transform: `scale(${zoom})` }}
          >
            <svg
              className="absolute inset-0 overflow-visible"
              width={layout.largura}
              height={layout.altura}
            >
              <defs>
                <marker
                  id="seta-fluxo"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,0 L8,4 L0,8 Z" className="fill-muted-foreground" />
                </marker>
              </defs>
              {layout.edges.map((e, i) => {
                const de = layout.posicoes[e.de];
                const para = layout.posicoes[e.para];
                if (!de || !para) return null;
                const x1 = de.x + NODE_W / 2;
                const y1 = de.y + NODE_H;
                const x2 = para.x + NODE_W / 2;
                const y2 = para.y - 6;
                const meio = y1 + Math.max((y2 - y1) / 2, GAP_Y / 3);
                const ativo = simulados.has(e.de) && simulados.has(e.para);
                return (
                  <g key={`${e.de}-${e.para}-${i}`}>
                    <path
                      d={`M ${x1} ${y1} L ${x1} ${meio} L ${x2} ${meio} L ${x2} ${y2}`}
                      fill="none"
                      strokeWidth={ativo ? 2.5 : 1.5}
                      className={ativo ? "stroke-primary" : "stroke-muted-foreground/50"}
                      markerEnd="url(#seta-fluxo)"
                    />
                    {e.rotulo && (
                      <foreignObject
                        x={Math.min(x1, x2) + Math.abs(x2 - x1) / 2 - 80}
                        y={meio - 22}
                        width={160}
                        height={22}
                      >
                        <div className="flex justify-center">
                          <span className="max-w-full truncate rounded border bg-card px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                            {e.rotulo}
                          </span>
                        </div>
                      </foreignObject>
                    )}
                  </g>
                );
              })}
            </svg>

            {graph.nodes.map((node) => {
              const pos = layout.posicoes[node.step_key];
              if (!pos) return null;
              const incompleto = blocoIncompleto(node);
              const ativo = selecionado === node.step_key;
              return (
                <div
                  key={node.step_key}
                  role="button"
                  tabIndex={0}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    onSelecionar(node.step_key);
                  }}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      onSelecionar(node.step_key);
                    }
                  }}
                  className={cn(
                    "group absolute flex flex-col gap-1 rounded-xl border p-3 text-left shadow-sm transition-all",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    CORES_TIPO[node.tipo] ?? "border-border bg-card",
                    ativo && "ring-2 ring-primary",
                    simulados.has(node.step_key) && !ativo && "ring-2 ring-primary/40",
                  )}
                  style={{ left: pos.x, top: pos.y, width: NODE_W, minHeight: NODE_H }}
                >
                  <div className="flex items-start gap-2">
                    <IconeBloco
                      nome={iconeDoTipo(node.tipo, node.config.evento)}
                      className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold leading-tight">
                        {node.titulo?.trim() || rotuloTipo(node.tipo, node.config.evento)}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {rotuloTipo(node.tipo, node.config.evento)}
                      </p>
                    </div>
                    {incompleto && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                        </TooltipTrigger>
                        <TooltipContent>Falta configurar este bloco</TooltipContent>
                      </Tooltip>
                    )}
                  </div>

                  {node.config.responsavel_nome && (
                    <p className="truncate text-[11px] text-muted-foreground">
                      Responsável: {node.config.responsavel_nome}
                    </p>
                  )}
                  {node.outcomes.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {node.outcomes.slice(0, 3).map((o) => (
                        <Badge key={o.outcome_key} variant="secondary" className="text-[10px]">
                          {o.rotulo || "sem nome"}
                        </Badge>
                      ))}
                      {node.outcomes.length > 3 && (
                        <Badge variant="outline" className="text-[10px]">
                          +{node.outcomes.length - 3}
                        </Badge>
                      )}
                    </div>
                  )}

                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Remover bloco"
                    className="absolute -right-2 -top-2 h-6 w-6 rounded-full border bg-card opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onRemover(node.step_key);
                    }}
                  >
                    <Trash2 className="h-3 w-3 text-destructive" />
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
