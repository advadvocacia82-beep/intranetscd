import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { calcularStatus, diasAte, hojeFortaleza, type StatusKey } from "@/lib/inssJudicial";

export type InssJudicialProcesso = Record<string, any> & {
  id: string; cliente_nome: string; numero_processo: string; fase: string; arquivado: boolean;
};

export interface ProcessoLista extends InssJudicialProcesso {
  ultimo_andamento?: string | null;
  data_ultimo_andamento?: string | null;
  proximo_prazo?: string | null;
  status: StatusKey;
  sem_mov_30: boolean;
}

const db = supabase as any;

export function useInssJudicialLista() {
  return useQuery({
    queryKey: ["inss-judicial"],
    refetchOnMount: "always", // o padrão global (false) deixava a lista sem as alterações recém-salvas
    queryFn: async (): Promise<ProcessoLista[]> => {
      const [p, m, z] = await Promise.all([
        db.from("inss_judicial_processos").select("*").order("updated_at", { ascending: false }),
        db.from("inss_judicial_movimentacoes").select("processo_id,data,tipo,descricao").order("data", { ascending: false }).order("created_at", { ascending: false }),
        db.from("inss_judicial_prazos").select("processo_id,data_final").eq("status", "aberto").order("data_final"),
      ]);
      if (p.error) throw p.error;
      const ult = new Map<string, any>();
      for (const r of m.data ?? []) if (!ult.has(r.processo_id)) ult.set(r.processo_id, r);
      const prz = new Map<string, string>();
      for (const r of z.data ?? []) if (!prz.has(r.processo_id)) prz.set(r.processo_id, r.data_final);
      return (p.data ?? []).map((x: any) => {
        const u = ult.get(x.id);
        const ref = u?.data ?? x.created_at?.slice(0, 10) ?? hojeFortaleza();
        const proximo = prz.get(x.id) ?? null;
        return {
          ...x,
          ultimo_andamento: u ? `${u.tipo}${u.descricao ? " — " + u.descricao : ""}` : null,
          data_ultimo_andamento: u?.data ?? null,
          proximo_prazo: proximo,
          status: calcularStatus(x.fase, x.arquivado, proximo),
          sem_mov_30: !x.arquivado && diasAte(ref) < -30,
        };
      });
    },
    staleTime: 60_000,
  });
}

export function useInssJudicialProcesso(id?: string) {
  return useQuery({
    queryKey: ["inss-judicial", id],
    refetchOnMount: "always", // o padrão global (false) deixava a lista sem as alterações recém-salvas
    enabled: !!id,
    queryFn: async () => {
      const [p, m, z, d] = await Promise.all([
        db.from("inss_judicial_processos").select("*").eq("id", id).maybeSingle(),
        db.from("inss_judicial_movimentacoes").select("*").eq("processo_id", id).order("data", { ascending: false }).order("created_at", { ascending: false }),
        db.from("inss_judicial_prazos").select("*").eq("processo_id", id).order("data_final"),
        db.from("inss_judicial_documentos").select("*").eq("processo_id", id).order("created_at", { ascending: false }),
      ]);
      if (p.error) throw p.error;
      return { processo: p.data as InssJudicialProcesso | null, movs: m.data ?? [], prazos: z.data ?? [], docs: d.data ?? [] };
    },
  });
}

export function useInssJudicialMutations() {
  const qc = useQueryClient();
  const done = (msg: string) => () => { qc.invalidateQueries({ queryKey: ["inss-judicial"] }); toast.success(msg); };
  const fail = (e: any) => toast.error(e?.message?.includes("inss_judicial_proc_num_uq") ? "Já existe um processo com este número." : e?.message || "Erro ao salvar");
  const tabela = (t: string) => db.from(t);
  const run = async (q: any) => { const { data, error } = await q; if (error) throw error; return data; };

  return {
    salvarProcesso: useMutation({
      mutationFn: (v: any) => run(v.id ? tabela("inss_judicial_processos").update(v).eq("id", v.id).select().single() : tabela("inss_judicial_processos").insert(v).select().single()),
      onSuccess: done("Processo salvo"), onError: fail,
    }),
    excluirProcesso: useMutation({ mutationFn: (id: string) => run(tabela("inss_judicial_processos").delete().eq("id", id)), onSuccess: done("Processo excluído"), onError: fail }),
    salvar: useMutation({
      mutationFn: ({ t, v }: { t: string; v: any }) => run(v.id ? tabela(t).update(v).eq("id", v.id) : tabela(t).insert(v)),
      onSuccess: done("Salvo"), onError: fail,
    }),
    excluir: useMutation({ mutationFn: ({ t, id }: { t: string; id: string }) => run(tabela(t).delete().eq("id", id)), onSuccess: done("Excluído"), onError: fail }),
  };
}
