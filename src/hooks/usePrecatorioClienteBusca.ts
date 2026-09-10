// Busca de clientes reais (sincronizados do ADVBox) para os lançamentos de
// Precatório / RPV / Alvará.
//
// CAUSA RAIZ do bug: as tabelas public.advbox_clients e public.advbox_lawsuits
// não possuíam GRANT para o papel `authenticated`, então toda consulta do
// autocomplete retornava erro de permissão (silenciosamente tratado como
// "nenhum resultado"). A correção liberou os GRANTs e centralizou a busca na
// função `precat_buscar_clientes`, que ignora acentos/caixa e procura por
// nome, CPF/CNPJ, número do processo interno e número CNJ.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ClienteBusca {
  advbox_id: number;
  name: string;
  document: string | null;
  cpf: string | null;
  cnpj: string | null;
  phone: string | null;
  email: string | null;
  person_type: string | null;
  processo: string | null;
  tribunal: string | null;
  processos_count: number;
  homonimos: number;
}

/** CPF/CNPJ parcialmente oculto — o suficiente para diferenciar homônimos. */
export function mascararDoc(valor?: string | null): string | null {
  const d = (valor ?? "").replace(/\D/g, "");
  if (d.length === 11) return `${d.slice(0, 3)}.***.**${d.slice(8, 9)}-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.***.***/****-${d.slice(12)}`;
  return null;
}

/** Debounce simples para não consultar a cada tecla. */
export function useDebounced<T>(value: T, delay = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export const MIN_CHARS_BUSCA = 2;

export function usePrecatorioClienteBusca(termo: string, enabled = true) {
  const debounced = useDebounced(termo.trim(), 300);
  const ativo = enabled && debounced.length >= MIN_CHARS_BUSCA;

  const query = useQuery({
    queryKey: ["precat-busca-clientes", debounced],
    enabled: ativo,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<ClienteBusca[]> => {
      const { data, error } = await (supabase as any).rpc("precat_buscar_clientes", {
        p_termo: debounced,
        p_limit: 20,
      });
      if (error) throw error;
      return (data ?? []) as ClienteBusca[];
    },
  });

  return {
    ...query,
    clientes: (query.data ?? []) as ClienteBusca[],
    termoAtivo: ativo,
    termoCurto: debounced.length > 0 && debounced.length < MIN_CHARS_BUSCA,
  };
}
