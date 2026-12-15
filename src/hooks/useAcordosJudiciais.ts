// Dados dos Acordos Judiciais (Financeiro). Tabelas próprias — não toca em fin_lancamentos.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { AcordoJudicial, ParcelaAcordo, StatusAcordo } from "@/lib/acordosJudiciais";

const db = supabase as any;
export const ACORDOS_KEY = ["fin-acordos-judiciais"];

async function todas<T>(montar: () => any): Promise<T[]> {
  const out: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await montar().range(de, de + 999);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const num = (v: any) => (v == null ? null : Number(v));
const normAcordo = (a: any): AcordoJudicial => ({
  ...a,
  valor_total: Number(a.valor_total) || 0,
  honorarios_percentual: num(a.honorarios_percentual),
  honorarios_valor: num(a.honorarios_valor),
});
const normParcela = (p: any): ParcelaAcordo => ({ ...p, valor: Number(p.valor) || 0, valor_pago: num(p.valor_pago) });

export function useAcordosJudiciais() {
  return useQuery({
    queryKey: ACORDOS_KEY,
    staleTime: 60_000,
    queryFn: async () => {
      const [acordos, parcelas] = await Promise.all([
        todas<any>(() => db.from("fin_acordos_judiciais").select("*").is("deleted_at", null).order("created_at", { ascending: false }).order("id")),
        todas<any>(() => db.from("fin_acordos_judiciais_parcelas").select("*").order("data_vencimento").order("id")),
      ]);
      const vivos = new Set(acordos.map((a) => a.id));
      return {
        acordos: acordos.map(normAcordo),
        parcelas: parcelas.filter((p) => vivos.has(p.acordo_id)).map(normParcela),
      };
    },
  });
}

export type AcordoDados = Omit<AcordoJudicial, "id" | "created_at">;
export type ParcelaNova = { numero: number; data_vencimento: string; valor: number };

const mensagem = (e: any) => {
  const m = String(e?.message || e || "");
  if (/row-level security|permission denied/i.test(m)) return "Você não tem permissão para esta ação no financeiro.";
  return m || "Não foi possível salvar.";
};

export function useAcordoMutations() {
  const qc = useQueryClient();
  const ok = (msg: string) => () => { toast.success(msg); qc.invalidateQueries({ queryKey: ACORDOS_KEY }); };
  const erro = (e: any) => toast.error(mensagem(e));

  /** Mantém a situação do acordo coerente com as parcelas: tudo pago = quitado; reabriu = em andamento. */
  async function ajustarStatus(acordoId: string) {
    const [{ data: ps }, { data: a }] = await Promise.all([
      db.from("fin_acordos_judiciais_parcelas").select("data_pagamento").eq("acordo_id", acordoId),
      db.from("fin_acordos_judiciais").select("status").eq("id", acordoId).maybeSingle(),
    ]);
    if (!a || !ps) return;
    const tudoPago = ps.length > 0 && ps.every((p: any) => !!p.data_pagamento);
    const novo: StatusAcordo | null =
      tudoPago && a.status === "ativo" ? "quitado" : !tudoPago && a.status === "quitado" ? "ativo" : null;
    if (novo) await db.from("fin_acordos_judiciais").update({ status: novo }).eq("id", acordoId);
  }

  const criar = useMutation({
    mutationFn: async ({ acordo, parcelas }: { acordo: AcordoDados; parcelas: ParcelaNova[] }) => {
      const { data, error } = await db.rpc("fin_acordo_judicial_criar", { p_acordo: acordo, p_parcelas: parcelas });
      if (error) throw error;
      return data as string;
    },
    onSuccess: ok("Acordo cadastrado."),
    onError: erro,
  });

  const atualizar = useMutation({
    mutationFn: async ({ id, acordo }: { id: string; acordo: Partial<AcordoDados> }) => {
      const { data, error } = await db.from("fin_acordos_judiciais").update(acordo).eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Você não tem permissão para esta ação no financeiro.");
    },
    onSuccess: ok("Acordo atualizado."),
    onError: erro,
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await db.from("fin_acordos_judiciais").update({ deleted_at: new Date().toISOString() }).eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Somente o gestor do financeiro pode excluir um acordo.");
    },
    onSuccess: ok("Acordo excluído."),
    onError: erro,
  });

  const salvarParcela = useMutation({
    mutationFn: async ({ id, acordo_id, dados }: { id?: string; acordo_id: string; dados: Partial<ParcelaAcordo> }) => {
      const q = id
        ? db.from("fin_acordos_judiciais_parcelas").update(dados).eq("id", id).select("id")
        : db.from("fin_acordos_judiciais_parcelas").insert({ ...dados, acordo_id }).select("id");
      const { data, error } = await q;
      if (error) throw error;
      if (!data?.length) throw new Error("Você não tem permissão para esta ação no financeiro.");
      await ajustarStatus(acordo_id);
    },
    onSuccess: ok("Parcela salva."),
    onError: erro,
  });

  const removerParcela = useMutation({
    mutationFn: async ({ id, acordo_id }: { id: string; acordo_id: string }) => {
      const { data, error } = await db.from("fin_acordos_judiciais_parcelas").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Você não tem permissão para esta ação no financeiro.");
      await ajustarStatus(acordo_id);
    },
    onSuccess: ok("Parcela removida."),
    onError: erro,
  });

  return { criar, atualizar, excluir, salvarParcela, removerParcela };
}
