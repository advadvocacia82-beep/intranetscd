/**
 * Linha do tempo de uma execução — somente leitura e imutável.
 * Lê `flow_run_events` e mostra o histórico em linguagem natural.
 */

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useLinhaDoTempo, type ExecucaoLinha } from "@/hooks/useAutomacaoExecucoes";
import { etapasPercorridas, narrarEventos, urlTarefaAdvbox } from "@/lib/automacao/timeline";

interface Props {
  execucao: ExecucaoLinha | null;
  onClose: () => void;
}

export function TimelineExecucao({ execucao, onClose }: Props) {
  const { data, isLoading, error } = useLinhaDoTempo(execucao?.id ?? null);
  const [aberto, setAberto] = useState<string[]>([]);

  const eventos = useMemo(() => narrarEventos(data ?? []), [data]);
  const percorridas = useMemo(() => etapasPercorridas(data ?? []), [data]);

  return (
    <Sheet open={!!execucao} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="text-base">
            {execucao?.cliente_nome || "Execução"}{" "}
            {execucao?.processo_numero && (
              <span className="font-normal text-muted-foreground">
                · {execucao.processo_numero}
              </span>
            )}
          </SheetTitle>
          <SheetDescription>
            {execucao?.fluxo_nome ?? "Fluxo"}
            {execucao?.numero_versao ? ` (v${execucao.numero_versao})` : ""} · histórico completo,
            somente leitura.
          </SheetDescription>
        </SheetHeader>

        {percorridas.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1 rounded-lg border bg-muted/30 p-3">
            <span className="mr-1 text-xs font-medium text-muted-foreground">
              Caminho percorrido:
            </span>
            {percorridas.map((k, i) => (
              <span key={k} className="flex items-center gap-1">
                <Badge
                  variant={k === execucao?.current_step_key ? "default" : "secondary"}
                  className="text-[11px]"
                >
                  {k}
                </Badge>
                {i < percorridas.length - 1 && (
                  <span aria-hidden className="text-muted-foreground">
                    →
                  </span>
                )}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {isLoading && (
            <>
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </>
          )}

          {error && (
            <p className="text-sm text-destructive">
              Não foi possível carregar o histórico agora. Feche e abra novamente.
            </p>
          )}

          {!isLoading && !error && eventos.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Esta execução ainda não registrou nenhum acontecimento.
            </p>
          )}

          {eventos.map((ev) => {
            const url = urlTarefaAdvbox(ev.advboxPostId);
            const expandido = aberto.includes(ev.id);
            const Icone =
              ev.destaque === "atencao"
                ? AlertTriangle
                : ev.destaque === "sucesso"
                  ? CheckCircle2
                  : Circle;
            return (
              <div key={ev.id} className="flex gap-3">
                <div className="flex flex-col items-center pt-1">
                  <Icone
                    className={`h-4 w-4 shrink-0 ${
                      ev.destaque === "atencao"
                        ? "text-amber-600"
                        : ev.destaque === "sucesso"
                          ? "text-emerald-600"
                          : "text-muted-foreground"
                    }`}
                  />
                  <div className="mt-1 w-px flex-1 bg-border" />
                </div>
                <div className="flex-1 pb-3">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-xs tabular-nums text-muted-foreground">{ev.quando}</span>
                    <span className="text-sm font-medium">{ev.titulo}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {ev.autor}
                    </Badge>
                  </div>
                  {ev.linhas.map((l, i) => (
                    <p key={i} className="text-xs text-muted-foreground">
                      {l}
                    </p>
                  ))}
                  <div className="mt-1 flex items-center gap-2">
                    {url && (
                      <Button asChild size="sm" variant="ghost" className="h-6 gap-1 px-2 text-xs">
                        <a href={url} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3 w-3" />
                          Abrir tarefa no ADVBOX
                        </a>
                      </Button>
                    )}
                    {ev.payload && Object.keys(ev.payload).length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 gap-1 px-2 text-xs"
                        onClick={() =>
                          setAberto((a) =>
                            a.includes(ev.id) ? a.filter((x) => x !== ev.id) : [...a, ev.id],
                          )
                        }
                      >
                        <ChevronDown
                          className={`h-3 w-3 transition-transform ${expandido ? "rotate-180" : ""}`}
                        />
                        Detalhes
                      </Button>
                    )}
                  </div>
                  {expandido && (
                    <pre className="mt-1 max-h-56 overflow-auto rounded-md bg-muted/50 p-2 text-[11px]">
                      {JSON.stringify(ev.payload, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {isLoading && (
          <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Carregando histórico…
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}
