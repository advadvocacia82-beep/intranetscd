/**
 * Biblioteca de modelos padrão de fluxo.
 *
 * O que a instalação faz:
 * 1. Troca cada PAPEL do modelo (ex.: REDATOR_PETICOES) por um colaborador REAL do ADVBOX.
 * 2. Cria o fluxo como RASCUNHO — nada roda antes de a Dra. Sueli revisar e publicar.
 * 3. Grava o vínculo (grupo de ação) apenas se ele foi confirmado na tela.
 * 4. É idempotente: o mesmo modelo não instala duas vezes (`flow_definitions.template_id`).
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { FLOW_TEMPLATES } from "@/data/flow-templates";
import { normalizarGraph } from "@/lib/automacao/graph";
import type {
  FlowGraph,
  FlowStatus,
  FlowTemplate,
  MapeamentoPapeis,
} from "@/types/automacao";

const db = supabase as any;

export const CHAVE_INSTALADOS = ["automacao", "templates", "instalados"];

/** Rótulo amigável de cada papel do modelo. */
export const ROTULO_PAPEL: Record<string, string> = {
  TRIAGEM_DOCUMENTOS: "Triagem de documentos",
  REDATOR_PETICOES: "Quem redige as peças",
  ADVOGADA_REVISORA: "Advogada que revisa e decide",
  PROTOCOLO: "Quem protocola",
  CONTROLADORIA: "Controladoria / cálculos",
  ATENDIMENTO_CLIENTE: "Atendimento ao cliente",
};

export function rotuloPapel(papel: string): string {
  return ROTULO_PAPEL[papel] ?? papel.split("_").join(" ").toLowerCase();
}

export function templatesPorArea(): Array<{ area: string; modelos: FlowTemplate[] }> {
  const mapa = new Map<string, FlowTemplate[]>();
  FLOW_TEMPLATES.forEach((t) => {
    if (!mapa.has(t.area)) mapa.set(t.area, []);
    mapa.get(t.area)!.push(t);
  });
  return [...mapa.entries()].map(([area, modelos]) => ({ area, modelos }));
}

/** Papéis realmente usados pelas tarefas do modelo. */
export function papeisDoModelo(t: FlowTemplate): string[] {
  const usados = new Set<string>();
  t.graph.nodes.forEach((n) => {
    if (n.tipo === "criar_tarefa" && n.config.papel_template) {
      usados.add(n.config.papel_template);
    }
  });
  return [...usados];
}

export function resumoDoModelo(t: FlowTemplate) {
  const tarefas = t.graph.nodes.filter((n) => n.tipo === "criar_tarefa");
  const decisoes = t.graph.nodes.filter((n) => (n.outcomes?.length ?? 0) > 1).length;
  const fins = t.graph.nodes.filter((n) => n.tipo === "encerrar").length;
  return {
    tarefas: tarefas.length,
    decisoes,
    fins,
    passos: tarefas.map((n) => n.titulo || "Tarefa"),
  };
}

/** Fluxos já criados a partir de modelos. */
export function useFluxosDeModelos() {
  return useQuery({
    queryKey: CHAVE_INSTALADOS,
    queryFn: async () => {
      const r = await db
        .from("flow_definitions")
        .select("id, nome, status, template_id, template_instalado_em")
        .not("template_id", "is", null);
      if (r.error) throw r.error;
      const mapa = new Map<
        string,
        { id: string; nome: string; status: FlowStatus; instalado_em: string | null }
      >();
      (r.data ?? []).forEach((d: any) =>
        mapa.set(d.template_id, {
          id: d.id,
          nome: d.nome,
          status: d.status,
          instalado_em: d.template_instalado_em,
        }),
      );
      return mapa;
    },
    staleTime: 1000 * 30,
    refetchOnWindowFocus: false,
  });
}

/** Aplica o mapeamento de papéis ao grafo do modelo. */
export function aplicarPapeis(graph: FlowGraph, mapa: MapeamentoPapeis): FlowGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      const papel = n.config.papel_template;
      if (n.tipo !== "criar_tarefa" || !papel) return n;
      const pessoa = mapa[papel] ?? null;
      return {
        ...n,
        config: {
          ...n.config,
          responsavel_modo: "colaborador",
          responsavel_advbox_user_id: pessoa?.id ?? null,
          responsavel_nome: pessoa?.nome ?? null,
        },
      };
    }),
  };
}

export interface InstalarModeloInput {
  template: FlowTemplate;
  papeis: MapeamentoPapeis;
  /** Grupo de ação REAL do ADVBOX confirmado na tela. Sem isso, o fluxo fica sem vínculo. */
  grupoAcao?: string | null;
}

export function useInstalarModelo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ template, papeis, grupoAcao }: InstalarModeloInput): Promise<string> => {
      const faltando = papeisDoModelo(template).filter((p) => !papeis[p]?.id);
      if (faltando.length) {
        throw new Error(
          `Escolha o responsável para: ${faltando.map(rotuloPapel).join(", ")}.`,
        );
      }

      const existente = await db
        .from("flow_definitions")
        .select("id")
        .eq("template_id", template.id)
        .maybeSingle();
      if (existente.error) throw existente.error;
      if (existente.data) {
        throw new Error("Este modelo já foi instalado. Abra o fluxo existente para editar.");
      }

      const { data: sessao } = await supabase.auth.getUser();
      const graph = normalizarGraph(aplicarPapeis(template.graph, papeis) as FlowGraph);

      const def = await db
        .from("flow_definitions")
        .insert({
          nome: template.nome,
          area: template.area,
          descricao: template.descricao,
          status: "rascunho" as FlowStatus,
          created_by: sessao?.user?.id ?? null,
          template_id: template.id,
          template_instalado_em: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (def.error) throw def.error;
      const flowId = def.data.id as string;

      const versao = await db
        .from("flow_versions")
        .insert({ flow_id: flowId, numero_versao: 1, graph })
        .select("id")
        .single();
      if (versao.error) throw versao.error;

      // espelha os blocos para o motor (mesmo formato do rascunho salvo no construtor)
      const steps = await db
        .from("flow_steps")
        .insert(
          graph.nodes.map((n, i) => ({
            version_id: versao.data.id,
            step_key: n.step_key,
            tipo: n.tipo,
            ordem: n.ordem ?? i,
            config: { ...n.config, titulo: n.titulo, proximo_step_key: n.proximo_step_key },
          })),
        )
        .select("id, step_key");
      if (steps.error) throw steps.error;

      const idPorStep = new Map<string, string>(
        (steps.data ?? []).map((r: any) => [r.step_key, r.id]),
      );
      const outcomes = graph.nodes.flatMap((n) =>
        (n.outcomes ?? []).map((o, i) => ({
          step_id: idPorStep.get(n.step_key)!,
          outcome_key: o.outcome_key,
          rotulo: o.rotulo,
          sinonimos: o.sinonimos ?? [],
          exemplos: o.exemplos ?? [],
          proximo_step_key: o.proximo_step_key,
          ordem: o.ordem ?? i,
        })),
      );
      if (outcomes.length) {
        const ins = await db.from("flow_step_outcomes").insert(outcomes);
        if (ins.error) throw ins.error;
      }

      if (grupoAcao) {
        const tr = await db.from("flow_triggers").insert({
          flow_id: flowId,
          kind: "grupo_acao",
          valor_texto: grupoAcao,
          valor_id: null,
          ativo: true,
        });
        if (tr.error) throw tr.error;
      }

      await db.from("flow_audit_log").insert({
        acao: "modelo_instalado",
        entidade: "flow_definitions",
        entidade_id: flowId,
        entidade_nome: template.nome,
        detalhes: {
          template_id: template.id,
          papeis: Object.fromEntries(
            Object.entries(papeis).map(([p, v]) => [p, v?.nome ?? null]),
          ),
          grupo_acao: grupoAcao ?? null,
        },
        actor_id: sessao?.user?.id ?? null,
      });

      return flowId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVE_INSTALADOS });
      qc.invalidateQueries({ queryKey: ["automacao", "fluxos"] });
      toast.success("Modelo instalado como rascunho. Revise e publique quando estiver de acordo.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível instalar o modelo."),
  });
}
