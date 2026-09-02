import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { normalizarRotulo } from "./normalizar";
import type { Caixa, Formato, PapelDocumento, Variavel } from "./types";

export type CatalogoVariaveis = Map<string, Variavel>;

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

function paraCaixa(valor: string | null): Caixa {
  return CAIXAS.includes(valor as Caixa) ? (valor as Caixa) : "nenhuma";
}

function paraFormato(valor: string | null): Formato {
  return FORMATOS.includes(valor as Formato) ? (valor as Formato) : "texto";
}

/**
 * Catálogo indexado por rotulo_norm (a unicidade em doc_variaveis é na coluna
 * `chave`; a busca do motor é sempre pelo rótulo normalizado).
 * Os aliases de doc_variavel_aliases apontam para a variável de destino.
 */
export function useCatalogoVariaveis() {
  return useQuery<CatalogoVariaveis>({
    queryKey: ["doc-variaveis-catalogo"],
    queryFn: async () => {
      const [variaveisRes, aliasesRes] = await Promise.all([
        supabase
          .from("doc_variaveis")
          .select(
            "id, grupo, chave, rotulo, rotulo_norm, formato, automatica, origem_tabela, origem_coluna, origem_expressao, negrito, caixa, prefixo, sufixo, fallback, obrigatoria, papel"
          ),
        supabase.from("doc_variavel_aliases").select("variavel_id, rotulo, rotulo_norm"),
      ]);
      if (variaveisRes.error) throw variaveisRes.error;
      if (aliasesRes.error) throw aliasesRes.error;

      const catalogo: CatalogoVariaveis = new Map();
      const porId = new Map<string, Variavel>();

      for (const row of variaveisRes.data ?? []) {
        const variavel: Variavel = {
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
          prefixo: row.prefixo ?? null,
          sufixo: row.sufixo ?? null,
          fallback: row.fallback ?? null,
          obrigatoria: row.obrigatoria ?? false,
          papel: (row.papel as PapelDocumento | null) ?? null,
        };
        porId.set(variavel.id, variavel);
        catalogo.set(variavel.rotulo_norm, variavel);
        catalogo.set(normalizarRotulo(variavel.chave), variavel);
      }

      for (const alias of aliasesRes.data ?? []) {
        const destino = porId.get(alias.variavel_id);
        if (!destino) continue;
        const chave = alias.rotulo_norm ?? normalizarRotulo(alias.rotulo);
        if (chave) catalogo.set(chave, destino);
      }

      return catalogo;
    },
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
