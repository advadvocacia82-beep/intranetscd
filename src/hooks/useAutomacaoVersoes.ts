/**
 * Histórico de versões de um fluxo: listar, comparar e restaurar.
 *
 * Restaurar NUNCA apaga versão nenhuma: o grafo antigo é copiado para um NOVO rascunho.
 * As execuções em andamento continuam na versão em que começaram (elas guardam `version_id`).
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { normalizarGraph } from "@/lib/automacao/graph";
import type { FlowVersionRow } from "@/types/automacao";

const db = supabase as any;

export interface VersaoItem extends FlowVersionRow {
  autor_nome: string | null;
  execucoes: number;
}

export function useVersoesFluxo(flowId?: string) {
  return useQuery({
    queryKey: ["automacao", "versoes", flowId],
    enabled: !!flowId,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<VersaoItem[]> => {
      const [versoes, runs] = await Promise.all([
        db
          .from("flow_versions")
          .select("*")
          .eq("flow_id", flowId)
          .order("numero_versao", { ascending: false }),
        db.from("flow_runs").select("version_id").eq("flow_id", flowId),
      ]);
      if (versoes.error) throw versoes.error;

      const contagem = new Map<string, number>();
      (runs.data ?? []).forEach((r: { version_id: string | null }) => {
        if (r.version_id) contagem.set(r.version_id, (contagem.get(r.version_id) ?? 0) + 1);
      });

      const criadores = Array.from(
        new Set((versoes.data ?? []).map((v: FlowVersionRow) => v.created_by).filter(Boolean)),
      ) as string[];

      const nomes = new Map<string, string>();
      if (criadores.length > 0) {
        const { data: perfis } = await db
          .from("profiles")
          .select("user_id, full_name")
          .in("user_id", criadores);
        (perfis ?? []).forEach((p: { user_id: string; full_name: string | null }) => {
          if (p.full_name) nomes.set(p.user_id, p.full_name);
        });
      }

      return (versoes.data ?? []).map((v: FlowVersionRow) => ({
        ...v,
        graph: normalizarGraph(v.graph),
        autor_nome: v.created_by ? (nomes.get(v.created_by) ?? null) : null,
        execucoes: contagem.get(v.id) ?? 0,
      }));
    },
  });
}

export function useRestaurarVersao(flowId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { versao: VersaoItem; justificativa: string }) => {
      const { data: sessao } = await supabase.auth.getUser();
      const uid = sessao?.user?.id ?? null;

      const { data: todas, error: erroLista } = await db
        .from("flow_versions")
        .select("id, numero_versao, publicado_em")
        .eq("flow_id", flowId)
        .order("numero_versao", { ascending: false });
      if (erroLista) throw erroLista;

      const rascunho = (todas ?? []).find((v: any) => !v.publicado_em);
      if (rascunho) {
        const { error } = await db
          .from("flow_versions")
          .update({ graph: args.versao.graph, updated_at: new Date().toISOString() })
          .eq("id", rascunho.id);
        if (error) throw error;
      } else {
        const proximo = ((todas ?? [])[0]?.numero_versao ?? 0) + 1;
        const { error } = await db.from("flow_versions").insert({
          flow_id: flowId,
          numero_versao: proximo,
          graph: args.versao.graph,
          created_by: uid,
        });
        if (error) throw error;
      }

      await db.from("flow_audit_log").insert({
        acao: "versao_restaurada",
        entidade: "flow_version",
        entidade_id: args.versao.id,
        detalhes: { flow_id: flowId, numero_versao: args.versao.numero_versao },
        justificativa: args.justificativa,
        actor_id: uid,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["automacao"] });
      toast.success(
        "Versão copiada para o rascunho. Confira o desenho e publique quando estiver certo.",
      );
    },
    onError: (e: any) => toast.error(e?.message ?? "Não foi possível restaurar a versão."),
  });
}

/** Auditoria do módulo (só administração e coordenação conseguem ler). */
export interface AuditoriaItem {
  id: string;
  acao: string;
  entidade: string;
  entidade_id: string | null;
  entidade_nome: string | null;
  detalhes: Record<string, any>;
  justificativa: string | null;
  actor_id: string | null;
  created_at: string;
  actor_nome?: string | null;
}

export function useAuditoriaAutomacao(limite = 200) {
  return useQuery({
    queryKey: ["automacao", "auditoria", limite],
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<AuditoriaItem[]> => {
      const { data, error } = await db
        .from("flow_audit_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limite);
      if (error) throw error;

      const atores = Array.from(
        new Set((data ?? []).map((l: AuditoriaItem) => l.actor_id).filter(Boolean)),
      ) as string[];
      const nomes = new Map<string, string>();
      if (atores.length > 0) {
        const { data: perfis } = await db
          .from("profiles")
          .select("user_id, full_name")
          .in("user_id", atores);
        (perfis ?? []).forEach((p: { user_id: string; full_name: string | null }) => {
          if (p.full_name) nomes.set(p.user_id, p.full_name);
        });
      }

      return (data ?? []).map((l: AuditoriaItem) => ({
        ...l,
        actor_nome: l.actor_id ? (nomes.get(l.actor_id) ?? null) : null,
      }));
    },
  });
}

/** Registra uma ação administrativa do módulo. Falhar aqui não interrompe a ação principal. */
export async function registrarAuditoria(entrada: {
  acao: string;
  entidade: string;
  entidade_id?: string | null;
  entidade_nome?: string | null;
  detalhes?: Record<string, unknown>;
  justificativa?: string | null;
}) {
  try {
    const { data: sessao } = await supabase.auth.getUser();
    await db.from("flow_audit_log").insert({
      acao: entrada.acao,
      entidade: entrada.entidade,
      entidade_id: entrada.entidade_id ?? null,
      entidade_nome: entrada.entidade_nome ?? null,
      detalhes: entrada.detalhes ?? {},
      justificativa: entrada.justificativa ?? null,
      actor_id: sessao?.user?.id ?? null,
    });
  } catch (e) {
    console.warn("[automacao] auditoria não registrada", e);
  }
}
