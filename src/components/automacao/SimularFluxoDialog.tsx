/**
 * Teste do fluxo com um processo real, SEM criar nada no ADVBOX.
 *
 * Toda a simulação acontece na tela: percorremos o desenho do fluxo, calculamos os prazos
 * a partir de hoje e mostramos a lista de tarefas que seriam criadas, além dos pontos em que
 * o fluxo depende da resposta de alguém. Nenhuma execução é gravada e nenhuma tarefa é enviada.
 */

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FlaskConical, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { VARIAVEIS_DISPONIVEIS } from "@/lib/automacao/variaveis";
import type { FlowGraph, FlowNode } from "@/types/automacao";

const db = supabase as any;

interface Processo {
  advbox_id: number;
  number: string | null;
  customer_name: string | null;
  area: string | null;
  phase: string | null;
  responsible_name: string | null;
}

interface PassoSimulado {
  ordem: number;
  titulo: string;
  tipo: string;
  responsavel: string;
  prazoInterno: string | null;
  prazoFinal: string | null;
  descricao: string;
  observacao?: string;
  opcoes?: string[];
}

function somarDias(dias?: number | null): string | null {
  if (dias == null) return null;
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toLocaleDateString("pt-BR");
}

/** Percorre o desenho a partir da etapa inicial. Em ramificações, mostra as opções e para. */
function simular(graph: FlowGraph, processo: Processo | null): PassoSimulado[] {
  const nodes = new Map<string, FlowNode>();
  graph.nodes.forEach((n) => nodes.set(n.step_key, n));

  // Substitui as variáveis pelos dados REAIS do processo escolhido; o que não vem do
  // espelho local mostra o exemplo do catálogo, deixando claro que é prévia.
  const valores = new Map<string, string>([
    ["cliente.nome", processo?.customer_name ?? ""],
    ["processo.numero", processo?.number ?? ""],
    ["processo.area", processo?.area ?? ""],
    ["processo.fase", processo?.phase ?? ""],
    ["responsavel.nome", processo?.responsible_name ?? ""],
  ]);
  const exemplos = new Map(VARIAVEIS_DISPONIVEIS.map((v) => [v.chave, `(${v.rotulo.toLowerCase()})`]));
  const aplicar = (texto: string) =>
    (texto ?? "").replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (inteiro, chave: string) => {
      const real = valores.get(chave);
      if (real) return real;
      return exemplos.get(chave) ?? inteiro;
    });

  const passos: PassoSimulado[] = [];
  const visitados = new Set<string>();
  let atual = graph.step_inicial;
  let ordem = 1;
  let dias = 0;

  while (atual && !visitados.has(atual) && passos.length < 40) {
    visitados.add(atual);
    const node = nodes.get(atual);
    if (!node) break;

    if (node.tipo === "criar_tarefa" || node.tipo === "aguardar_conclusao") {
      const interno = node.config.prazo_interno_dias ?? null;
      const final = node.config.prazo_final_dias ?? null;
      passos.push({
        ordem: ordem++,
        titulo: node.titulo || node.step_key,
        tipo: node.tipo === "criar_tarefa" ? "Tarefa no ADVBOX" : "Aguardar conclusão",
        responsavel:
          node.config.responsavel_nome ||
          (node.config.responsavel_advbox_user_id
            ? `ADVBOX #${node.config.responsavel_advbox_user_id}`
            : "⚠ sem responsável configurado"),
        prazoInterno: somarDias(interno == null ? null : dias + interno),
        prazoFinal: somarDias(final == null ? null : dias + final),
        descricao: aplicar(node.config.descricao ?? ""),
        opcoes: node.outcomes.length > 1 ? node.outcomes.map((o) => o.rotulo) : undefined,
        observacao:
          node.outcomes.length > 1
            ? "Aqui o fluxo espera a resposta da pessoa. O caminho seguinte depende do que ela escrever."
            : undefined,
      });
      dias += interno ?? 0;
      if (node.outcomes.length > 1) break;
      atual = node.outcomes[0]?.proximo_step_key ?? node.proximo_step_key;
      continue;
    }

    if (node.tipo === "condicao") {
      passos.push({
        ordem: ordem++,
        titulo: node.titulo || node.step_key,
        tipo: "Condição",
        responsavel: "—",
        prazoInterno: null,
        prazoFinal: null,
        descricao: `Confere se ${node.config.campo ?? "um dado do processo"} ${
          node.config.operador ?? ""
        } ${node.config.valor ?? ""}`.trim(),
        observacao: "O caminho depende do dado do processo no momento da execução.",
        opcoes: ["Se sim → " + (node.config.caminho_verdadeiro ?? "—"), "Se não → " + (node.config.caminho_falso ?? "—")],
      });
      break;
    }

    if (node.tipo === "encerrar") {
      passos.push({
        ordem: ordem++,
        titulo: node.titulo || "Encerrar",
        tipo: "Encerramento",
        responsavel: "—",
        prazoInterno: null,
        prazoFinal: null,
        descricao: node.config.motivo ?? "O fluxo termina aqui.",
      });
      break;
    }

    atual = node.proximo_step_key;
  }

  return passos;
}

interface Props {
  graph: FlowGraph;
  nomeFluxo: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}

export function SimularFluxoDialog({ graph, nomeFluxo, open, onOpenChange }: Props) {
  const [termo, setTermo] = useState("");
  const [busca, setBusca] = useState("");
  const [processo, setProcesso] = useState<Processo | null>(null);

  const { data: processos, isLoading } = useQuery({
    queryKey: ["automacao", "simular-processos", busca],
    enabled: open && busca.trim().length >= 3,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<Processo[]> => {
      const { data, error } = await db
        .from("advbox_lawsuits")
        .select("advbox_id, number, customer_name, area, phase, responsible_name")
        .or(`number.ilike.%${busca.trim()}%,customer_name.ilike.%${busca.trim()}%`)
        .limit(10);
      if (error) throw error;
      return (data ?? []) as Processo[];
    },
  });

  const passos = useMemo(() => simular(graph, processo), [graph, processo]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FlaskConical className="h-4 w-4 text-primary" />
            Testar o fluxo — {nomeFluxo}
          </DialogTitle>
          <DialogDescription>
            Escolha um processo de verdade e veja quais tarefas seriam criadas, para quem e com que
            prazo. Nada é criado no ADVBOX e nada é gravado: é só uma prévia.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label className="text-xs">Processo (número ou nome do cliente)</Label>
          <div className="flex gap-2">
            <Input
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && setBusca(termo)}
              placeholder="Digite ao menos 3 letras"
              className="h-9"
            />
            <Button size="sm" variant="secondary" className="h-9 gap-1" onClick={() => setBusca(termo)}>
              <Search className="h-4 w-4" />
              Buscar
            </Button>
          </div>

          {isLoading && <Skeleton className="h-10 w-full" />}
          {(processos ?? []).length > 0 && (
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border p-2">
              {(processos ?? []).map((p) => (
                <button
                  key={p.advbox_id}
                  type="button"
                  onClick={() => setProcesso(p)}
                  className={`w-full rounded-md px-2 py-1 text-left text-sm hover:bg-muted ${
                    processo?.advbox_id === p.advbox_id ? "bg-muted font-medium" : ""
                  }`}
                >
                  {p.customer_name || "Cliente não informado"}{" "}
                  <span className="text-xs text-muted-foreground">{p.number ?? ""}</span>
                </button>
              ))}
            </div>
          )}
          {busca.trim().length >= 3 && !isLoading && (processos ?? []).length === 0 && (
            <p className="text-xs text-muted-foreground">Nenhum processo encontrado com esse termo.</p>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">
            O que aconteceria {processo ? `no processo de ${processo.customer_name ?? "—"}` : "hoje"}
          </p>
          {passos.length === 0 && (
            <p className="text-sm text-muted-foreground">
              O fluxo ainda não tem etapa inicial nem tarefas para simular.
            </p>
          )}
          {passos.map((p) => (
            <div key={p.ordem} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{p.ordem}</Badge>
                <span className="text-sm font-medium">{p.titulo}</span>
                <Badge variant="secondary" className="text-[10px]">
                  {p.tipo}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Responsável: {p.responsavel}
                {p.prazoInterno ? ` · Prazo interno ${p.prazoInterno}` : ""}
                {p.prazoFinal ? ` · Prazo final ${p.prazoFinal}` : ""}
              </p>
              {p.descricao && <p className="mt-1 text-sm">{p.descricao}</p>}
              {p.opcoes && (
                <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
                  {p.opcoes.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
              )}
              {p.observacao && <p className="mt-1 text-xs text-amber-600">{p.observacao}</p>}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
