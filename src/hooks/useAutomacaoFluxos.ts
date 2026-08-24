/**
 * Leitura e escrita dos fluxos de automação (tabelas flow_*).
 *
 * Como o versionamento funciona:
 * - Editar sempre acontece em uma versão RASCUNHO (`publicado_em IS NULL`).
 * - Publicar preenche `publicado_em`, aponta `flow_definitions.current_version_id`
 *   e coloca o fluxo como Ativo. A versão publicada não é mais editada.
 * - Ao voltar a editar um fluxo já publicado, criamos um novo rascunho copiando o grafo.
 *   Execuções em andamento continuam na versão antiga (elas guardam `version_id`).
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { criarGraphVazio, normalizarGraph } from "@/lib/automacao/graph";
import type {
  FlowDefinitionRow,
  FlowGraph,
  FlowStatus,
  FlowTriggerKind,
  FlowTriggerRow,
  FlowVersionRow,
  FluxoCompleto,
  FluxoListItem,
} from "@/types/automacao";

const CHAVE_LISTA = ["automacao", "fluxos"];
const chaveFluxo = (id: string) => ["automacao", "fluxo", id];

/** `any` pontual: as tabelas flow_* ainda não estão nos tipos gerados do banco. */
const db = supabase as any;

// ─────────────────────────────────────────────────────────────
// Lista
// ─────────────────────────────────────────────────────────────

export function useFluxosLista() {
  return useQuery({
    queryKey: CHAVE_LISTA,
    queryFn: async (): Promise<FluxoListItem[]> => {
      const [defs, triggers, versoes, runs] = await Promise.all([
        db.from("flow_definitions").select("*").order("updated_at", { ascending: false }),
        db.from("flow_triggers").select("*").eq("ativo", true),
        db.from("flow_versions").select("id, flow_id, numero_versao"),
        db.from("flow_runs").select("flow_id").eq("status", "ativo"),
      ]);
      if (defs.error) throw defs.error;
      if (triggers.error) throw triggers.error;
      if (versoes.error) throw versoes.error;
      if (runs.error) throw runs.error;

      const porFluxoTriggers = new Map<string, FlowTriggerRow[]>();
      (triggers.data ?? []).forEach((t: FlowTriggerRow) => {
        if (!porFluxoTriggers.has(t.flow_id)) porFluxoTriggers.set(t.flow_id, []);
        porFluxoTriggers.get(t.flow_id)!.push(t);
      });

      const maiorVersao = new Map<string, number>();
      (versoes.data ?? []).forEach((v: { flow_id: string; numero_versao: number }) => {
        maiorVersao.set(v.flow_id, Math.max(maiorVersao.get(v.flow_id) ?? 0, v.numero_versao));
      });

      const execucoes = new Map<string, number>();
      (runs.data ?? []).forEach((r: { flow_id: string }) => {
        execucoes.set(r.flow_id, (execucoes.get(r.flow_id) ?? 0) + 1);
      });

      return (defs.data ?? []).map((d: FlowDefinitionRow) => ({
        ...d,
        triggers: porFluxoTriggers.get(d.id) ?? [],
        numero_versao: maiorVersao.get(d.id) ?? null,
        execucoes_ativas: execucoes.get(d.id) ?? 0,
      }));
    },
    staleTime: 1000 * 60,
    refetchOnWindowFocus: false,
  });
}

// ─────────────────────────────────────────────────────────────
// Detalhe (construtor)
// ─────────────────────────────────────────────────────────────

export function useFluxo(id?: string) {
  return useQuery({
    queryKey: chaveFluxo(id ?? "novo"),
    enabled: !!id,
    queryFn: async (): Promise<FluxoCompleto> => {
      const [def, versoes, triggers] = await Promise.all([
        db.from("flow_definitions").select("*").eq("id", id).maybeSingle(),
        db
          .from("flow_versions")
          .select("*")
          .eq("flow_id", id)
          .order("numero_versao", { ascending: false }),
        db.from("flow_triggers").select("*").eq("flow_id", id).order("prioridade"),
      ]);
      if (def.error) throw def.error;
      if (!def.data) throw new Error("Fluxo não encontrado.");
      if (versoes.error) throw versoes.error;
      if (triggers.error) throw triggers.error;

      const lista = (versoes.data ?? []) as FlowVersionRow[];
      const publicada = lista.find((v) => !!v.publicado_em) ?? null;
      let rascunho = lista.find((v) => !v.publicado_em) ?? null;

      // fluxo publicado sem rascunho aberto → cria um novo rascunho a partir da versão em vigor
      if (!rascunho) {
        const base = publicada?.graph ?? criarGraphVazio();
        const proximo = (lista[0]?.numero_versao ?? 0) + 1;
        const criada = await db
          .from("flow_versions")
          .insert({ flow_id: id, numero_versao: proximo, graph: base })
          .select("*")
          .single();
        if (criada.error) throw criada.error;
        rascunho = criada.data as FlowVersionRow;
      }

      return {
        definicao: def.data as FlowDefinitionRow,
        versao: { ...rascunho, graph: normalizarGraph(rascunho.graph) },
        versaoPublicada: publicada
          ? { ...publicada, graph: normalizarGraph(publicada.graph) }
          : null,
        triggers: (triggers.data ?? []) as FlowTriggerRow[],
      };
    },
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
}

// ─────────────────────────────────────────────────────────────
// Criar
// ─────────────────────────────────────────────────────────────

export interface NovoFluxoInput {
  nome: string;
  area: string | null;
  descricao?: string | null;
  vinculo: {
    kind: FlowTriggerKind;
    valor_texto: string | null;
    valor_id: number | null;
  };
  /** Quando informado, copia o grafo deste fluxo. */
  duplicarDeFluxoId?: string | null;
}

export function useCriarFluxo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: NovoFluxoInput): Promise<string> => {
      const { data: sessao } = await supabase.auth.getUser();

      let graph: FlowGraph = criarGraphVazio();
      if (input.duplicarDeFluxoId) {
        const origem = await db
          .from("flow_versions")
          .select("graph, publicado_em, numero_versao")
          .eq("flow_id", input.duplicarDeFluxoId)
          .order("numero_versao", { ascending: false });
        if (origem.error) throw origem.error;
        const lista = (origem.data ?? []) as FlowVersionRow[];
        const base = lista.find((v) => !!v.publicado_em) ?? lista[0];
        if (base) graph = normalizarGraph(base.graph);
      }

      const def = await db
        .from("flow_definitions")
        .insert({
          nome: input.nome,
          area: input.area,
          descricao: input.descricao ?? null,
          status: "rascunho" as FlowStatus,
          created_by: sessao?.user?.id ?? null,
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

      if (input.vinculo.valor_texto || input.vinculo.valor_id) {
        const trig = await db.from("flow_triggers").insert({
          flow_id: flowId,
          kind: input.vinculo.kind,
          valor_texto: input.vinculo.valor_texto,
          valor_id: input.vinculo.valor_id,
        });
        if (trig.error) throw trig.error;
      }

      return flowId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVE_LISTA });
      toast.success("Fluxo criado como rascunho.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível criar o fluxo."),
  });
}

// ─────────────────────────────────────────────────────────────
// Salvar rascunho
// ─────────────────────────────────────────────────────────────

/**
 * Grava o desenho no rascunho e espelha os blocos nas tabelas normalizadas
 * (`flow_steps` / `flow_step_outcomes`), que é de onde o motor da Etapa 3 vai ler.
 */
async function espelharSteps(versionId: string, graph: FlowGraph) {
  const apagar = await db.from("flow_steps").delete().eq("version_id", versionId);
  if (apagar.error) throw apagar.error;
  if (graph.nodes.length === 0) return;

  const inseridos = await db
    .from("flow_steps")
    .insert(
      graph.nodes.map((n, i) => ({
        version_id: versionId,
        step_key: n.step_key,
        tipo: n.tipo,
        ordem: n.ordem ?? i,
        config: { ...n.config, titulo: n.titulo, proximo_step_key: n.proximo_step_key },
      })),
    )
    .select("id, step_key");
  if (inseridos.error) throw inseridos.error;

  const idPorStep = new Map<string, string>(
    (inseridos.data ?? []).map((r: { id: string; step_key: string }) => [r.step_key, r.id]),
  );

  const outcomes = graph.nodes.flatMap((n) =>
    n.outcomes.map((o, i) => ({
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
}

export interface SalvarRascunhoInput {
  flowId: string;
  versionId: string;
  graph: FlowGraph;
  nome?: string;
  area?: string | null;
}

export function useSalvarRascunho() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SalvarRascunhoInput) => {
      const v = await db
        .from("flow_versions")
        .update({ graph: input.graph })
        .eq("id", input.versionId)
        .is("publicado_em", null);
      if (v.error) throw v.error;

      if (input.nome !== undefined || input.area !== undefined) {
        const patch: Record<string, unknown> = {};
        if (input.nome !== undefined) patch.nome = input.nome;
        if (input.area !== undefined) patch.area = input.area;
        const d = await db.from("flow_definitions").update(patch).eq("id", input.flowId);
        if (d.error) throw d.error;
      }

      await espelharSteps(input.versionId, input.graph);
    },
    onSuccess: (_r, input) => {
      qc.invalidateQueries({ queryKey: CHAVE_LISTA });
      qc.invalidateQueries({ queryKey: chaveFluxo(input.flowId) });
    },
  });
}

// ─────────────────────────────────────────────────────────────
// Publicar
// ─────────────────────────────────────────────────────────────

export function usePublicarFluxo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SalvarRascunhoInput) => {
      const { data: sessao } = await supabase.auth.getUser();

      const v = await db
        .from("flow_versions")
        .update({
          graph: input.graph,
          publicado_em: new Date().toISOString(),
          publicado_por: sessao?.user?.id ?? null,
        })
        .eq("id", input.versionId)
        .is("publicado_em", null)
        .select("id, numero_versao")
        .maybeSingle();
      if (v.error) throw v.error;
      if (!v.data) throw new Error("Esta versão já foi publicada. Recarregue a tela.");

      await espelharSteps(input.versionId, input.graph);

      const d = await db
        .from("flow_definitions")
        .update({ status: "ativo" as FlowStatus, current_version_id: input.versionId })
        .eq("id", input.flowId);
      if (d.error) throw d.error;

      return v.data.numero_versao as number;
    },
    onSuccess: (numero, input) => {
      qc.invalidateQueries({ queryKey: CHAVE_LISTA });
      qc.invalidateQueries({ queryKey: chaveFluxo(input.flowId) });
      toast.success(
        `Fluxo publicado na versão ${numero}. Vale para os processos novos; os que já estão em andamento seguem na versão anterior.`,
      );
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível publicar o fluxo."),
  });
}

// ─────────────────────────────────────────────────────────────
// Status e duplicação
// ─────────────────────────────────────────────────────────────

export function useAlterarStatusFluxo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: FlowStatus }) => {
      const r = await db.from("flow_definitions").update({ status }).eq("id", id);
      if (r.error) throw r.error;
      return status;
    },
    onSuccess: (status, { id }) => {
      qc.invalidateQueries({ queryKey: CHAVE_LISTA });
      qc.invalidateQueries({ queryKey: chaveFluxo(id) });
      const msg: Record<FlowStatus, string> = {
        ativo: "Fluxo ativado.",
        pausado: "Fluxo pausado. Nenhum processo novo entra na automação.",
        arquivado: "Fluxo arquivado.",
        rascunho: "Fluxo voltou para rascunho.",
      };
      toast.success(msg[status]);
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível mudar o status."),
  });
}

export function useDuplicarFluxo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (fluxo: FluxoListItem): Promise<string> => {
      const { data: sessao } = await supabase.auth.getUser();

      const versoes = await db
        .from("flow_versions")
        .select("*")
        .eq("flow_id", fluxo.id)
        .order("numero_versao", { ascending: false });
      if (versoes.error) throw versoes.error;
      const lista = (versoes.data ?? []) as FlowVersionRow[];
      const base = lista.find((v) => !!v.publicado_em) ?? lista[0];
      const graph = base ? normalizarGraph(base.graph) : criarGraphVazio();

      const def = await db
        .from("flow_definitions")
        .insert({
          nome: `${fluxo.nome} (cópia)`,
          area: fluxo.area,
          descricao: fluxo.descricao,
          status: "rascunho" as FlowStatus,
          created_by: sessao?.user?.id ?? null,
        })
        .select("id")
        .single();
      if (def.error) throw def.error;
      const novoId = def.data.id as string;

      const nv = await db
        .from("flow_versions")
        .insert({ flow_id: novoId, numero_versao: 1, graph });
      if (nv.error) throw nv.error;

      if (fluxo.triggers.length) {
        const t = await db.from("flow_triggers").insert(
          fluxo.triggers.map((tr) => ({
            flow_id: novoId,
            kind: tr.kind,
            valor_texto: tr.valor_texto,
            valor_id: tr.valor_id,
            prioridade: tr.prioridade,
            ativo: tr.ativo,
          })),
        );
        if (t.error) throw t.error;
      }
      return novoId;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CHAVE_LISTA });
      toast.success("Cópia criada como rascunho. O fluxo original não foi alterado.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível duplicar o fluxo."),
  });
}

// ─────────────────────────────────────────────────────────────
// Vínculo com o ADVBOX (gatilhos)
// ─────────────────────────────────────────────────────────────

export function useSalvarVinculo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      flowId,
      kind,
      valor_texto,
      valor_id,
    }: {
      flowId: string;
      kind: FlowTriggerKind;
      valor_texto: string | null;
      valor_id: number | null;
    }) => {
      const apagar = await db.from("flow_triggers").delete().eq("flow_id", flowId);
      if (apagar.error) throw apagar.error;
      if (!valor_texto && !valor_id) return;
      const ins = await db
        .from("flow_triggers")
        .insert({ flow_id: flowId, kind, valor_texto, valor_id });
      if (ins.error) throw ins.error;
    },
    onSuccess: (_r, { flowId }) => {
      qc.invalidateQueries({ queryKey: CHAVE_LISTA });
      qc.invalidateQueries({ queryKey: chaveFluxo(flowId) });
      toast.success("Vínculo com o ADVBOX atualizado.");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível salvar o vínculo."),
  });
}
