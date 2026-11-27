import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  TABELA_CLIENTE,
  TABELA_CLIENTE_COMPL,
  TABELA_ESCRITORIO,
  TABELA_PROCESSO,
  TABELA_PROCESSO_COMPL,
  TABELA_USUARIO,
} from "@/lib/modelos/resolver";
import type { RegistroContexto } from "@/lib/modelos/types";

export interface ClienteResumo {
  advbox_id: number;
  name: string;
  cpf: string | null;
  cnpj: string | null;
}

export interface ProcessoResumo {
  advbox_id: number;
  number: string | null;
  name: string | null;
  customer_id: number | null;
  customer_name: string | null;
}

export interface AdvogadoResumo {
  id: string;
  user_id: string;
  full_name: string | null;
  oab: string | null;
  cargo: string | null;
}

/** Busca de clientes no ADVBOX por nome, CPF ou CNPJ (server-side, 25 por vez). */
export function useBuscaClientes(termo: string) {
  // Vírgula, parênteses e aspas quebram o filtro .or() do PostgREST ("Silva, João"): viram espaço.
  const t = termo.replace(/[,()"\\]/g, " ").replace(/\s+/g, " ").trim();
  return useQuery<ClienteResumo[]>({
    queryKey: ["gerar-busca-clientes", t],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      let q = supabase
        .from("advbox_clients")
        .select("advbox_id, name, cpf, cnpj")
        .order("name")
        .limit(25);
      if (t) {
        const digitos = t.replace(/\D/g, "");
        const filtros = [`name.ilike.%${t}%`];
        if (digitos.length >= 3) {
          filtros.push(`cpf.ilike.%${digitos}%`, `cnpj.ilike.%${digitos}%`);
        }
        q = q.or(filtros.join(","));
      }
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as ClienteResumo[];
    },
  });
}

/** Processos do ADVBOX; com cliente escolhido, os dele vêm primeiro. */
export function useBuscaProcessos(termo: string, clienteId: number | null) {
  // Vírgula, parênteses e aspas quebram o filtro .or() do PostgREST ("Silva, João"): viram espaço.
  const t = termo.replace(/[,()"\\]/g, " ").replace(/\s+/g, " ").trim();
  return useQuery<{ doCliente: ProcessoResumo[]; outros: ProcessoResumo[] }>({
    queryKey: ["gerar-busca-processos", t, clienteId],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const colunas = "advbox_id, number, name, customer_id, customer_name";
      const aplicar = (q: any) => {
        if (!t) return q;
        const digitos = t.replace(/\D/g, "");
        const filtros = [`name.ilike.%${t}%`, `number.ilike.%${t}%`, `customer_name.ilike.%${t}%`];
        if (digitos.length >= 3) filtros.push(`number.ilike.%${digitos}%`);
        return q.or(filtros.join(","));
      };

      const doClientePromise = clienteId
        ? aplicar(
            supabase.from("advbox_lawsuits").select(colunas).eq("customer_id", clienteId)
          ).limit(25)
        : Promise.resolve({ data: [], error: null });

      const [doCliente, outros] = await Promise.all([
        doClientePromise,
        aplicar(supabase.from("advbox_lawsuits").select(colunas))
          .order("advbox_id", { ascending: false })
          .limit(25),
      ]);
      if ((doCliente as any).error) throw (doCliente as any).error;
      if ((outros as any).error) throw (outros as any).error;

      const meus = ((doCliente as any).data ?? []) as ProcessoResumo[];
      const idsMeus = new Set(meus.map((p) => p.advbox_id));
      return {
        doCliente: meus,
        outros: (((outros as any).data ?? []) as ProcessoResumo[]).filter(
          (p) => !idsMeus.has(p.advbox_id)
        ),
      };
    },
  });
}

/** Advogados do escritório (perfis aprovados) para o select de usuário. */
export function useAdvogadosEscritorio() {
  return useQuery<AdvogadoResumo[]>({
    queryKey: ["gerar-advogados-escritorio"],
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, user_id, full_name, oab, cargo")
        .eq("approved", true)
        .order("full_name");
      if (error) throw error;
      return (data ?? []) as AdvogadoResumo[];
    },
  });
}

/**
 * Contexto do motor de variáveis: os registros REAIS de cada fonte, indexados
 * pelo nome da tabela que o mapeamento em `doc_variaveis` aponta. Nada de
 * adivinhação — se a coluna não vier daqui, a variável fica pendente.
 */
export function useContextoPreenchimento(params: {
  clienteId: number | null;
  processoId: number | null;
  usuarioId: string | null;
}) {
  const { clienteId, processoId, usuarioId } = params;

  const query = useQuery({
    queryKey: ["gerar-contexto", clienteId, processoId, usuarioId],
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const [cliente, clienteCompl, processo, processoCompl, escritorio, usuario, advogados] =
        await Promise.all([
          clienteId
            ? supabase.from("advbox_clients").select("*").eq("advbox_id", clienteId).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          clienteId
            ? supabase
                .from("doc_cliente_complemento")
                .select("*")
                .eq("advbox_client_id", clienteId)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          processoId
            ? supabase.from("advbox_lawsuits").select("*").eq("advbox_id", processoId).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          processoId
            ? supabase
                .from("doc_processo_complemento")
                .select("*")
                .eq("advbox_lawsuit_id", processoId)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          supabase.from("escritorio_config").select("*").limit(1).maybeSingle(),
          usuarioId
            ? supabase.from("profiles").select("*").eq("user_id", usuarioId).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
          supabase
            .from("profiles")
            .select("full_name, oab, cargo, cpf")
            .eq("approved", true)
            .not("oab", "is", null)
            .order("full_name"),
        ]);

      for (const r of [cliente, clienteCompl, processo, processoCompl, escritorio, usuario, advogados]) {
        if ((r as any).error) throw (r as any).error;
      }

      return {
        registros: {
          [TABELA_CLIENTE]: ((cliente as any).data ?? undefined) as RegistroContexto | undefined,
          [TABELA_CLIENTE_COMPL]: ((clienteCompl as any).data ?? undefined) as
            | RegistroContexto
            | undefined,
          [TABELA_PROCESSO]: ((processo as any).data ?? undefined) as RegistroContexto | undefined,
          [TABELA_PROCESSO_COMPL]: ((processoCompl as any).data ?? undefined) as
            | RegistroContexto
            | undefined,
          [TABELA_ESCRITORIO]: ((escritorio as any).data ?? undefined) as
            | RegistroContexto
            | undefined,
          [TABELA_USUARIO]: ((usuario as any).data ?? undefined) as RegistroContexto | undefined,
        } as Record<string, RegistroContexto | undefined>,
        advogados: (((advogados as any).data ?? []) as RegistroContexto[]),
      };
    },
  });

  const registros = useMemo(() => query.data?.registros ?? {}, [query.data]);
  const advogados = useMemo(() => query.data?.advogados ?? [], [query.data]);

  return {
    registros,
    advogados,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error as Error | null,
  };
}
