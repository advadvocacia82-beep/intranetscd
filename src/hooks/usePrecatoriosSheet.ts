// Dados de Precatórios / RPV / Alvarás espelhados da planilha oficial do escritório.
// A leitura das credenciais do Google fica 100% na Edge Function (nunca no frontend).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type CategoriaSheet = "PRECATORIO" | "RPV" | "ALVARA";

export interface SheetRegistro {
  id: string;
  categoria: CategoriaSheet;
  aba: string;
  linha: number | null;
  numero_processo: string | null;
  beneficiario: string | null;
  cliente: string | null;
  numero_documento: string | null;
  orgao_julgador: string | null;
  cpf: string | null;
  tipo_beneficio: string | null;
  valor_bruto: number | null;
  honorarios: number | null;
  valor_liquido: number | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
  data_pagamento_texto: string | null;
  status: string;
  situacao: string | null;
  observacoes: string | null;
  dados_bancarios: string | null;
  chave_pix: string | null;
  synced_at: string;
}

export interface SheetSyncState {
  file_name: string | null;
  file_modified_time: string | null;
  last_sync_at: string | null;
  total_registros: number;
  por_categoria: Record<string, number>;
  ultimo_erro: string | null;
}

export function useSheetRegistros(categoria: CategoriaSheet) {
  return useQuery({
    queryKey: ["precat-sheet", categoria],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("precat_sheet_registros")
        .select("*")
        .eq("categoria", categoria)
        .order("aba", { ascending: true })
        .order("linha", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as SheetRegistro[];
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useSheetSyncState() {
  return useQuery({
    queryKey: ["precat-sheet-state"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("precat_sheet_sync_state")
        .select("file_name, file_modified_time, last_sync_at, total_registros, por_categoria, ultimo_erro")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as unknown as SheetSyncState | null;
    },
    staleTime: 60 * 1000,
  });
}

export function useSheetSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("precatorios-sheet-sync", {
        body: { op: "sync" },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      return data as {
        total: number;
        por_categoria: Record<string, number>;
        arquivo: string;
      };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["precat-sheet"] });
      qc.invalidateQueries({ queryKey: ["precat-sheet-state"] });
      toast.success(`Planilha sincronizada: ${res.total} registros`);
    },
    onError: (e: any) =>
      toast.error(e?.message || "Não foi possível sincronizar a planilha do Google Drive"),
  });
}
