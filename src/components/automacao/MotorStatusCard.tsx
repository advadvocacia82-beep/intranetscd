/**
 * Controle do modo do motor de automação + saúde do último ciclo.
 *
 * Modos:
 * - desligado: o motor não faz nada
 * - simulação: executa toda a lógica e registra os eventos, sem criar nada no ADVBOX
 * - ativo: cria as tarefas de verdade no ADVBOX
 *
 * A virada para "ativo" é decisão humana e só administradores podem fazer.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, PauseCircle, PlayCircle, Sparkles, TestTube2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { registrarAuditoria } from "@/hooks/useAutomacaoVersoes";
import { toast } from "sonner";

const db = supabase as any;

type Modo = "desligado" | "simulacao" | "ativo";

interface MotorEstado {
  modo: Modo;
  pausaMotivo: string | null;
  ultimoCiclo: string | null;
  duracaoMs: number | null;
  itensProcessados: number | null;
  chamadasJanela: number | null;
  orcamentoJanela: number | null;
  limiarConfianca: number;
  modeloIa: string | null;
  maxClassificacoes: number;
  maxTarefasPorHora: number;
  pausadoEm: string | null;
  excecoesAbertas: number;
}

const ROTULOS: Record<Modo, { texto: string; explica: string; icone: typeof Activity }> = {
  desligado: {
    texto: "Desligado",
    explica: "O motor não está fazendo nada. Nenhuma tarefa é criada.",
    icone: PauseCircle,
  },
  simulacao: {
    texto: "Simulação",
    explica:
      "O motor percorre os fluxos e registra tudo o que faria, mas não cria nada no ADVBOX. Bom para conferir antes de valer de verdade.",
    icone: TestTube2,
  },
  ativo: {
    texto: "Ativo",
    explica: "O motor está criando as tarefas de verdade no ADVBOX.",
    icone: PlayCircle,
  },
};

function useMotorEstado() {
  return useQuery({
    queryKey: ["automacao", "motor-estado"],
    queryFn: async (): Promise<MotorEstado> => {
      const [cfg, estado, excecoes] = await Promise.all([
        db
          .from("flow_engine_config")
          .select(
            "modo, pausa_motivo, pausado_em, orcamento_chamadas_por_janela, limiar_confianca, modelo_ia, max_classificacoes_por_tick, max_tarefas_por_hora",
          )
          .eq("id", "default")
          .maybeSingle(),
        db
          .from("flow_sync_state")
          .select("last_run_at, last_run_duration_ms, itens_processados, chamadas_janela")
          .eq("id", "flow-engine")
          .maybeSingle(),
        db
          .from("flow_exceptions")
          .select("id", { count: "exact", head: true })
          .eq("status", "aberta"),
      ]);
      if (cfg.error) throw cfg.error;
      return {
        modo: (cfg.data?.modo ?? "desligado") as Modo,
        pausaMotivo: cfg.data?.pausa_motivo ?? null,
        ultimoCiclo: estado.data?.last_run_at ?? null,
        duracaoMs: estado.data?.last_run_duration_ms ?? null,
        itensProcessados: estado.data?.itens_processados ?? null,
        chamadasJanela: estado.data?.chamadas_janela ?? null,
        orcamentoJanela: cfg.data?.orcamento_chamadas_por_janela ?? null,
        limiarConfianca: Number(cfg.data?.limiar_confianca ?? 0.75),
        modeloIa: cfg.data?.modelo_ia ?? null,
        maxClassificacoes: Number(cfg.data?.max_classificacoes_por_tick ?? 20),
        maxTarefasPorHora: Number(cfg.data?.max_tarefas_por_hora ?? 50),
        pausadoEm: cfg.data?.pausado_em ?? null,
        excecoesAbertas: excecoes.count ?? 0,
      };
    },
    staleTime: 1000 * 30,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

export function MotorStatusCard() {
  const { isAdmin } = useUserRole();
  const { data, isLoading } = useMotorEstado();
  const queryClient = useQueryClient();

  const trocar = useMutation({
    mutationFn: async (modo: Modo) => {
      const { error } = await db
        .from("flow_engine_config")
        .update({
          modo,
          // Sair do estado pausado limpa o aviso: quem religou assumiu a decisão.
          pausado_em: null,
          pausa_motivo: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", "default");
      if (error) throw error;
      await registrarAuditoria({
        acao: modo === "desligado" ? "motor_pausado_automaticamente" : "motor_modo_alterado",
        entidade: "motor",
        entidade_nome: `Motor de automação (${ROTULOS[modo].texto})`,
        detalhes: { modo },
      });
      return modo;
    },
    onSuccess: (modo) => {
      queryClient.invalidateQueries({ queryKey: ["automacao"] });
      toast.success(`Motor agora está em modo ${ROTULOS[modo].texto.toLowerCase()}.`);
    },
    onError: () =>
      toast.error("Não foi possível mudar o modo do motor. Só administradores podem fazer isso."),
  });

  const salvarLimite = useMutation({
    mutationFn: async (limite: number) => {
      const { error } = await db
        .from("flow_engine_config")
        .update({ max_tarefas_por_hora: limite, updated_at: new Date().toISOString() })
        .eq("id", "default");
      if (error) throw error;
      await registrarAuditoria({
        acao: "motor_limite_alterado",
        entidade: "motor",
        entidade_nome: "Limite de tarefas por hora",
        detalhes: { max_tarefas_por_hora: limite },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["automacao"] });
      toast.success("Limite de segurança atualizado.");
    },
    onError: () => toast.error("Não foi possível salvar. Só administradores podem alterar."),
  });

  const salvarIa = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      const { error } = await db
        .from("flow_engine_config")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", "default");
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["automacao"] });
      toast.success("Configuração da IA atualizada.");
    },
    onError: () => toast.error("Não foi possível salvar. Só administradores podem alterar."),
  });

  const modo = data?.modo ?? "desligado";
  const rotulo = ROTULOS[modo];
  const Icone = rotulo.icone;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Icone className="h-4 w-4 text-primary" />
          Motor de automação
          {isLoading ? (
            <Skeleton className="h-5 w-20" />
          ) : (
            <Badge
              variant={modo === "ativo" ? "default" : modo === "simulacao" ? "secondary" : "outline"}
            >
              {rotulo.texto}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{rotulo.explica}</p>

        {data?.pausadoEm && (
          <p className="text-xs text-muted-foreground">
            Pausado em {new Date(data.pausadoEm).toLocaleString("pt-BR")}.
          </p>
        )}

        {data?.pausaMotivo && (
          <p className="flex items-start gap-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {data.pausaMotivo}
          </p>
        )}

        <dl className="grid gap-3 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Último ciclo</dt>
            <dd className="font-medium">
              {data?.ultimoCiclo
                ? new Date(data.ultimoCiclo).toLocaleString("pt-BR")
                : "Ainda não executou"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Duração</dt>
            <dd className="font-medium tabular-nums">
              {data?.duracaoMs != null ? `${(data.duracaoMs / 1000).toFixed(1)}s` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Itens no ciclo</dt>
            <dd className="font-medium tabular-nums">{data?.itensProcessados ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Chamadas ADVBOX (hora)</dt>
            <dd className="font-medium tabular-nums">
              {data?.chamadasJanela ?? 0}
              {data?.orcamentoJanela ? ` / ${data.orcamentoJanela}` : ""}
            </dd>
          </div>
        </dl>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm">
            A IA interpreta a conclusão e escolhe entre os resultados já cadastrados no fluxo — nunca
            cria caminho novo.
          </span>
          <Button size="sm" variant="ghost" className="ml-auto" asChild>
            <Link to="/automacao/auditoria">Ver auditoria</Link>
          </Button>
          {(data?.excecoesAbertas ?? 0) > 0 && (
            <Button size="sm" variant="outline" asChild>
              <Link to="/automacao/excecoes">
                {data?.excecoesAbertas} pendência{(data?.excecoesAbertas ?? 0) > 1 ? "s" : ""} para decidir
              </Link>
            </Button>
          )}
        </div>

        {isAdmin && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label className="text-xs">Exigência de certeza da IA</Label>
              <Select
                value={String(data?.limiarConfianca ?? 0.75)}
                onValueChange={(v) => salvarIa.mutate({ limiar_confianca: Number(v) })}
              >
                <SelectTrigger className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0.6">Mais flexível (60%)</SelectItem>
                  <SelectItem value="0.75">Equilibrado (75%)</SelectItem>
                  <SelectItem value="0.9">Mais rigoroso (90%)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Modelo usado na classificação</Label>
              <Select
                value={data?.modeloIa ?? "google/gemini-3.7-flash"}
                onValueChange={(v) => salvarIa.mutate({ modelo_ia: v })}
              >
                <SelectTrigger className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="google/gemini-3.7-flash">Rápido e econômico</SelectItem>
                  <SelectItem value="google/gemini-3-pro">Mais criterioso</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Limite de tarefas por hora (segurança)</Label>
              <Select
                value={String(data?.maxTarefasPorHora ?? 50)}
                onValueChange={(v) => salvarLimite.mutate(Number(v))}
              >
                <SelectTrigger className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="20">20 tarefas</SelectItem>
                  <SelectItem value="50">50 tarefas (recomendado)</SelectItem>
                  <SelectItem value="100">100 tarefas</SelectItem>
                  <SelectItem value="200">200 tarefas</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Se o motor passar desse número em uma hora, ele se desliga sozinho e avisa a
                administração.
              </p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Máximo de classificações por ciclo</Label>
              <Select
                value={String(data?.maxClassificacoes ?? 20)}
                onValueChange={(v) => salvarIa.mutate({ max_classificacoes_por_tick: Number(v) })}
              >
                <SelectTrigger className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}

        {isAdmin && (
          <div className="flex flex-wrap gap-2 pt-1">
            {modo !== "desligado" && (
              <Button
                size="sm"
                variant="destructive"
                className="gap-1"
                disabled={trocar.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      "Desligar o motor agora? Nenhuma tarefa nova será criada até você ligar de novo. As tarefas já criadas no ADVBOX continuam lá.",
                    )
                  ) {
                    trocar.mutate("desligado");
                  }
                }}
              >
                <PauseCircle className="h-4 w-4" />
                Desligar agora
              </Button>
            )}
            {(["desligado", "simulacao", "ativo"] as Modo[]).map((m) => (
              <Button
                key={m}
                size="sm"
                variant={m === modo ? "default" : "outline"}
                disabled={trocar.isPending || m === modo}
                onClick={() => trocar.mutate(m)}
              >
                {ROTULOS[m].texto}
              </Button>
            ))}
          </div>
        )}
        {!isAdmin && (
          <p className="text-xs text-muted-foreground">
            Só administradores podem ligar ou desligar o motor.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
