/**
 * FONTE ÚNICA dos dados de Tarefas na tela.
 * Minhas Tarefas, Painel da gestão, Agenda, lista "Todas" e o contador do menu leem o MESMO
 * cache (`advbox_tarefas_cache`, todas as linhas, paginado) e contam com as MESMAS funções de
 * `tarefas-painel-core` — por isso mostram sempre o mesmo número.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useUserRole } from "@/hooks/useUserRole";
import { isColaboradorValido, useColaboradoresAdvbox, type ColaboradorAdvbox } from "@/hooks/useColaboradoresAdvbox";
import {
  type ColaboradorPainel, type TarefaPainel, contarBlocos, diaFortaleza, tarefasDe,
} from "../../supabase/functions/_shared/tarefas-painel-core";

export const CHAVE_TAREFAS = ["advbox-cached-tasks"] as const;
const LOTE = 1000; // o banco devolve no máximo 1000 linhas por consulta

/** Lê TODAS as linhas de uma consulta, de 1000 em 1000. */
export async function lerTudo<T = any>(montar: (de: number, ate: number) => PromiseLike<{ data: any; error: any }>): Promise<T[]> {
  const out: T[] = [];
  for (let de = 0; de < 200_000; de += LOTE) {
    const { data, error } = await montar(de, de + LOTE - 1);
    if (error) throw error;
    out.push(...((data || []) as T[]));
    if (!data || data.length < LOTE) break;
  }
  return out;
}

/** Todas as tarefas do cache do ADVBox (sem o corte de 1000 linhas). */
export function useTarefasCache() {
  return useQuery({
    queryKey: CHAVE_TAREFAS,
    queryFn: () => lerTudo<any>((de, ate) =>
      supabase.from("advbox_tarefas_cache" as any).select("*").order("id", { ascending: true }).range(de, ate)),
    staleTime: 1000 * 60 * 5,
  });
}

export interface UltimaSync {
  started_at: string;
  finished_at: string | null;
  status: "success" | "partial" | "error" | "running" | string;
  error_message: string | null;
  records_synced: number | null;
  payload: any;
}

/** Última coleta de tarefas no ADVBox (atualiza sozinha a cada minuto). */
export function useUltimaSyncTarefas() {
  return useQuery({
    queryKey: ["advbox-tarefas-ultima-sync"],
    queryFn: async () => {
      const { data } = await supabase
        .from("advbox_sync_runs" as any)
        .select("started_at, finished_at, status, error_message, records_synced, payload")
        .eq("function_name", "advbox-tarefas-cache-sync")
        .order("started_at", { ascending: false })
        .limit(1);
      return ((data || [])[0] ?? null) as unknown as UltimaSync | null;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Colaborador do ADVBox ligado ao usuário logado (vínculo salvo; senão e-mail, CPF, telefone ou nome). */
export function useMeuColaborador(): { meu: ColaboradorAdvbox | null; colaboradores: ColaboradorAdvbox[]; carregando: boolean } {
  const { user } = useAuth();
  const { profile } = useProfile();
  const { data: colaboradores = [], isLoading } = useColaboradoresAdvbox();
  const meu = useMemo(() => {
    if (!user) return null;
    const email = norm(user.email || "");
    const nome = norm(profile?.full_name || "");
    const tel = (profile?.phone || "").replace(/\D/g, "");
    const cpf = (profile?.cpf || "").replace(/\D/g, "");
    return colaboradores.find((c) => c.intranet_user_id === user.id)
      || colaboradores.find((c) => email && norm(c.email || "") === email)
      || colaboradores.find((c) => cpf && (c.cpf || "").replace(/\D/g, "") === cpf)
      || colaboradores.find((c) => tel.length >= 10 && c.whatsapp && c.whatsapp.replace(/\D/g, "").endsWith(tel.slice(-10)))
      || colaboradores.find((c) => nome && c.nome && norm(c.nome) === nome)
      || null;
  }, [user, profile, colaboradores]);
  return { meu, colaboradores, carregando: isLoading };
}

export interface TarefasDados {
  hoje: string;
  tarefas: TarefaPainel[];
  /** colaboradores válidos (ativos na intranet e no ADVBox) com vínculo no ADVBox */
  colaboradores: ColaboradorPainel[];
  todosColaboradores: ColaboradorAdvbox[];
  meuColaborador: ColaboradorPainel | null;
  isAdmin: boolean;
  carregando: boolean;
  erro: unknown;
}

export function useTarefasDados(): TarefasDados {
  const { isAdmin } = useUserRole();
  const { meu, colaboradores: todos, carregando: carregandoColabs } = useMeuColaborador();
  const { data: linhas = [], isLoading, error } = useTarefasCache();
  const colaboradores = useMemo(
    () => todos.filter((c) => isColaboradorValido(c) && c.advbox_user_id)
      .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR")) as unknown as ColaboradorPainel[],
    [todos],
  );
  const meuColaborador = useMemo(
    () => (meu?.advbox_user_id ? (meu as unknown as ColaboradorPainel) : null),
    [meu],
  );
  return {
    hoje: diaFortaleza(), tarefas: linhas as TarefaPainel[], colaboradores, todosColaboradores: todos,
    meuColaborador, isAdmin, carregando: isLoading || carregandoColabs, erro: error,
  };
}

/**
 * Contador do menu lateral: tarefas reais do usuário que vencem hoje + atrasadas.
 * Consulta leve (só as pendentes da pessoa), contada com a mesma função das telas.
 */
export function useContadorMinhasTarefas(): { total: number; hoje: number; atrasadas: number } {
  const { meu } = useMeuColaborador();
  const advId = meu?.advbox_user_id ? Number(meu.advbox_user_id) : null;
  const { data } = useQuery({
    queryKey: [...CHAVE_TAREFAS, "contador", advId],
    enabled: !!advId,
    staleTime: 1000 * 60 * 5,
    refetchInterval: 1000 * 60 * 10,
    queryFn: async () => {
      const linhas = await lerTudo<TarefaPainel>((de, ate) =>
        (supabase.from("advbox_tarefas_cache" as any) as any).select("*")
          .contains("responsible_user_ids", [advId]).neq("status", "completed")
          .order("id", { ascending: true }).range(de, ate));
      const c = contarBlocos(tarefasDe(linhas, meu as unknown as ColaboradorPainel), diaFortaleza());
      return { hoje: c.hoje, atrasadas: c.atrasadas };
    },
  });
  const hoje = data?.hoje ?? 0, atrasadas = data?.atrasadas ?? 0;
  return { total: hoje + atrasadas, hoje, atrasadas };
}
