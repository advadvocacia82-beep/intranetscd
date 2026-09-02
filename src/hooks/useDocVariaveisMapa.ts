import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import { PADRAO_VARIAVEL } from "@/lib/modelos/extrair";
import type { Caixa, ContextoPreenchimento, Formato, PapelDocumento, Variavel } from "@/lib/modelos/types";

const FORMATOS: Formato[] = [
  "texto",
  "bloco",
  "bloco_rich",
  "numero",
  "data",
  "data_extenso",
  "moeda",
  "moeda_extenso",
  "documento",
  "telefone",
  "email",
  "url",
  "processo",
];

const CAIXAS: Caixa[] = ["nenhuma", "maiuscula", "minuscula", "titulo"];

function paraCaixa(v: string | null): Caixa {
  return CAIXAS.includes(v as Caixa) ? (v as Caixa) : "nenhuma";
}

function paraFormato(v: string | null): Formato {
  return FORMATOS.includes(v as Formato) ? (v as Formato) : "texto";
}

/** Catálogo completo, na ordem do menu do ADVBOX. */
export function useVariaveisMapa() {
  return useQuery<Variavel[]>({
    queryKey: ["doc-variaveis-mapa"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_variaveis")
        .select(
          "id, grupo, chave, rotulo, rotulo_norm, formato, automatica, origem_tabela, origem_coluna, origem_expressao, ordem, negrito, caixa, prefixo, sufixo, fallback, obrigatoria, papel"
        )
        .order("ordem", { ascending: true });
      if (error) throw error;
      type LinhaVar = {
        id: string;
        grupo: string;
        chave: string;
        rotulo: string;
        rotulo_norm: string | null;
        formato: string | null;
        automatica: boolean;
        origem_tabela: string | null;
        origem_coluna: string | null;
        origem_expressao: string | null;
        negrito: boolean | null;
        caixa: string | null;
        prefixo: string | null;
        sufixo: string | null;
        fallback: string | null;
        obrigatoria: boolean | null;
        papel: string | null;
      };
      return ((data ?? []) as unknown as LinhaVar[]).map((row) => ({
        id: row.id,
        grupo: row.grupo,
        chave: row.chave,
        rotulo: row.rotulo,
        rotulo_norm: row.rotulo_norm ?? normalizarRotulo(row.rotulo),
        formato: paraFormato(row.formato),
        automatica: row.automatica,
        origem_tabela: row.origem_tabela,
        origem_coluna: row.origem_coluna,
        origem_expressao: row.origem_expressao,
        negrito: row.negrito ?? false,
        caixa: paraCaixa(row.caixa),
        prefixo: row.prefixo,
        sufixo: row.sufixo,
        fallback: row.fallback,
        obrigatoria: row.obrigatoria ?? false,
        papel: (row.papel as PapelDocumento | null) ?? null,
      }));
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export interface UsoModelo {
  id: string;
  nome: string;
}

/** Quais modelos usam cada rótulo (indexado pelo rótulo normalizado). */
export function useUsoVariaveis() {
  return useQuery<Map<string, UsoModelo[]>>({
    queryKey: ["doc-variaveis-uso"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_templates")
        .select("id, nome, conteudo")
        .is("deleted_at", null);
      if (error) throw error;
      const mapa = new Map<string, UsoModelo[]>();
      for (const t of data ?? []) {
        const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
        const vistos = new Set<string>();
        let m: RegExpExecArray | null;
        while ((m = regex.exec(String(t.conteudo ?? ""))) !== null) {
          const chave = normalizarRotulo(m[1] ?? "");
          if (!chave || vistos.has(chave)) continue;
          vistos.add(chave);
          const lista = mapa.get(chave) ?? [];
          lista.push({ id: t.id, nome: t.nome });
          mapa.set(chave, lista);
        }
      }
      return mapa;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export interface OpcaoAmostra {
  id: number;
  rotulo: string;
}

export function useClientesAmostra(busca: string) {
  return useQuery<OpcaoAmostra[]>({
    queryKey: ["doc-amostra-clientes", busca],
    queryFn: async () => {
      let q = supabase.from("advbox_clients").select("advbox_id, name").order("name").limit(30);
      if (busca.trim()) q = q.ilike("name", `%${busca.trim()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((c: { advbox_id: number; name: string | null }) => ({ id: c.advbox_id, rotulo: c.name ?? String(c.advbox_id) }));
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useProcessosAmostra(busca: string) {
  return useQuery<OpcaoAmostra[]>({
    queryKey: ["doc-amostra-processos", busca],
    queryFn: async () => {
      let q = supabase
        .from("advbox_lawsuits")
        .select("advbox_id, number, customer_name")
        .order("created_at", { ascending: false })
        .limit(30);
      if (busca.trim()) q = q.ilike("number", `%${busca.trim()}%`);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((p: { advbox_id: number; number: string | null; customer_name: string | null }) => ({
        id: p.advbox_id,
        rotulo: `${p.number ?? p.advbox_id}${p.customer_name ? ` — ${p.customer_name}` : ""}`,
      }));
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

/** Contexto real de amostra: cliente, processo, complementos, escritório e usuário. */
export function useContextoAmostra(clienteId: number | null, processoId: number | null) {
  const query = useQuery({
    queryKey: ["doc-contexto-amostra", clienteId, processoId],
    queryFn: async () => {
      const { data: sessao } = await supabase.auth.getUser();
      const userId = sessao?.user?.id ?? null;

      type Linha = Record<string, unknown> | null;

      const [cliente, clienteCompl, processo, processoCompl, escritorio, perfil, advogados] =
        await Promise.all<Linha | Record<string, unknown>[]>([
          (async (): Promise<Linha> => {
            if (!clienteId) return null;
            const { data } = await supabase
              .from("advbox_clients")
              .select("*")
              .eq("advbox_id", clienteId)
              .maybeSingle();
            return (data as Linha) ?? null;
          })(),
          (async (): Promise<Linha> => {
            if (!clienteId) return null;
            const { data } = await supabase
              .from("doc_cliente_complemento")
              .select("*")
              .eq("advbox_client_id", clienteId)
              .maybeSingle();
            return (data as Linha) ?? null;
          })(),
          (async (): Promise<Linha> => {
            if (!processoId) return null;
            const { data } = await supabase
              .from("advbox_lawsuits")
              .select("*")
              .eq("advbox_id", processoId)
              .maybeSingle();
            return (data as Linha) ?? null;
          })(),
          (async (): Promise<Linha> => {
            if (!processoId) return null;
            const { data } = await supabase
              .from("doc_processo_complemento")
              .select("*")
              .eq("advbox_lawsuit_id", processoId)
              .maybeSingle();
            return (data as Linha) ?? null;
          })(),
          (async (): Promise<Linha> => {
            const { data } = await supabase.from("escritorio_config").select("*").limit(1).maybeSingle();
            return (data as Linha) ?? null;
          })(),
          (async (): Promise<Linha> => {
            if (!userId) return null;
            const { data } = await supabase
              .from("profiles")
              .select("*")
              .eq("user_id", userId)
              .maybeSingle();
            return (data as Linha) ?? null;
          })(),
          (async (): Promise<Record<string, unknown>[]> => {
            const { data } = await supabase.from("profiles").select("full_name, oab").not("oab", "is", null);
            return (data ?? []) as Record<string, unknown>[];
          })(),
        ]);

      const linha = (v: unknown) =>
        v && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;

      const contexto: ContextoPreenchimento = {
        registros: {
          advbox_clients: linha(cliente),
          doc_cliente_complemento: linha(clienteCompl),
          advbox_lawsuits: linha(processo),
          doc_processo_complemento: linha(processoCompl),
          escritorio_config: linha(escritorio),
          profiles: linha(perfil),
        },
        advogados: Array.isArray(advogados) ? (advogados as Record<string, unknown>[]) : [],
        manuais: {},
      };
      return contexto;
    },
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  return query;
}

/** Salvamento otimista por linha, com desfazer. */
export function useSalvarOrigem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      id: string;
      origem_tabela: string | null;
      origem_coluna: string | null;
    }) => {
      const { error } = await supabase
        .from("doc_variaveis")
        .update({ origem_tabela: payload.origem_tabela, origem_coluna: payload.origem_coluna })
        .eq("id", payload.id);
      if (error) throw error;
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ["doc-variaveis-mapa"] });
      const anterior = qc.getQueryData<Variavel[]>(["doc-variaveis-mapa"]);
      qc.setQueryData<Variavel[]>(["doc-variaveis-mapa"], (atual) =>
        (atual ?? []).map((v) =>
          v.id === payload.id
            ? { ...v, origem_tabela: payload.origem_tabela, origem_coluna: payload.origem_coluna }
            : v
        )
      );
      return { anterior };
    },
    onError: (_e, _p, ctx) => {
      if (ctx?.anterior) qc.setQueryData(["doc-variaveis-mapa"], ctx.anterior);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["doc-variaveis-mapa"] });
      qc.invalidateQueries({ queryKey: ["doc-variaveis-catalogo"] });
    },
  });
}

/** Resumo do cabeçalho. */
export function useResumoMapeamento(variaveis: Variavel[] | undefined) {
  return useMemo(() => {
    const lista = variaveis ?? [];
    const automaticas = lista.filter((v) => v.automatica);
    const mapeadas = automaticas.filter(
      (v) => v.origem_expressao || (v.origem_tabela && v.origem_coluna)
    );
    return {
      total: lista.length,
      automaticas: automaticas.length,
      manuais: lista.length - automaticas.length,
      mapeadas: mapeadas.length,
      pendentes: automaticas.length - mapeadas.length,
      percentual: automaticas.length ? Math.round((mapeadas.length / automaticas.length) * 100) : 0,
    };
  }, [variaveis]);
}

/** Formatação por variável (catálogo da Fase 2): salva uma linha por vez. */
export interface FormatacaoVariavel {
  id: string;
  negrito?: boolean;
  caixa?: Caixa;
  prefixo?: string | null;
  sufixo?: string | null;
  fallback?: string | null;
  obrigatoria?: boolean;
  papel?: PapelDocumento | null;
}

export function useSalvarFormatacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...campos }: FormatacaoVariavel) => {
      const { error } = await supabase.from("doc_variaveis").update(campos).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc-variaveis-mapa"] });
      qc.invalidateQueries({ queryKey: ["doc-variaveis"] });
    },
  });
}
