// Precatórios / RPV / Alvarás.
//
// ARQUITETURA (fonte de verdade):
//   Google Sheets (planilha oficial)  → sincronização (Edge Function)
//   → Supabase `precat_sheet_registros` (base operacional da intranet)
//   → tela da intranet
//
// A planilha alimenta os campos originais. As edições feitas na intranet ficam
// gravadas na coluna `overrides` (jsonb) e são aplicadas POR CIMA dos valores da
// planilha na exibição. A sincronização nunca escreve em `overrides` e nunca
// apaga registros que já foram editados manualmente (`edited_at` preenchido).
// Ou seja: nenhuma edição do usuário é perdida em sincronizações futuras.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type CategoriaSheet = "PRECATORIO" | "RPV" | "ALVARA";

/** Campos que o usuário pode editar dentro da intranet. */
export interface SheetOverrides {
  cliente?: string | null;
  beneficiario?: string | null;
  numero_processo?: string | null;
  numero_documento?: string | null;
  tipo_beneficio?: string | null;
  valor_bruto?: number | null;
  honorarios?: number | null;
  valor_liquido?: number | null;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  status?: string;
  observacoes?: string | null;
}

export interface SheetRegistro {
  id: string;
  categoria: CategoriaSheet;
  /** "planilha" = importado automaticamente; "manual" = lançado na intranet. */
  origem?: "planilha" | "manual";
  tribunal?: string | null;
  vara?: string | null;
  honorarios_contratuais?: number | null;
  honorarios_sucumbenciais?: number | null;
  percentual_honorarios?: number | null;
  data_expedicao?: string | null;
  forma_recebimento?: string | null;
  telefone?: string | null;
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
  client_name_source?:
    | "sheet" | "beneficiario" | "advbox_lawsuit" | "advbox_client" | "processos"
    | "fin_lancamento" | "crm_cliente" | "portal_cliente" | "asaas_customer" | "asaas_charge"
    | "precat_related" | "cpf_cnpj" | "manual" | "unidentified";
  client_name_resolution_reason?: string | null;
  situacao: string | null;
  observacoes: string | null;
  dados_bancarios: string | null;
  chave_pix: string | null;
  synced_at: string;
  updated_at?: string | null;
  overrides: SheetOverrides;
  edited_at: string | null;
  edited_by: string | null;
  /** true quando algum campo foi editado manualmente na intranet */
  editado: boolean;
}

export interface SheetSyncState {
  file_name: string | null;
  file_modified_time: string | null;
  last_sync_at: string | null;
  total_registros: number;
  por_categoria: Record<string, number>;
  ultimo_erro: string | null;
}

const CAMPOS_EDITAVEIS: Array<keyof SheetOverrides> = [
  "cliente", "beneficiario", "numero_processo", "numero_documento", "tipo_beneficio",
  "valor_bruto", "honorarios", "valor_liquido", "data_vencimento", "data_pagamento",
  "status", "observacoes",
];

/** Aplica os `overrides` (edições da intranet) sobre os valores vindos da planilha. */
function aplicarOverrides(row: any): SheetRegistro {
  const ov: SheetOverrides = (row?.overrides ?? {}) as SheetOverrides;
  const merged: any = { ...row, overrides: ov };
  for (const k of CAMPOS_EDITAVEIS) {
    if (Object.prototype.hasOwnProperty.call(ov, k)) merged[k] = (ov as any)[k];
  }
  if (Object.prototype.hasOwnProperty.call(ov, "data_pagamento")) {
    merged.data_pagamento_texto = null;
  }
  merged.editado = Object.keys(ov).length > 0;
  if (Object.prototype.hasOwnProperty.call(ov, "cliente")) {
    merged.client_name_source = "manual";
  }
  return merged as SheetRegistro;
}

export function useSheetRegistros(categoria: CategoriaSheet) {
  return useQuery({
    queryKey: ["precat-sheet", categoria],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("precat_sheet_registros")
        .select("*")
        .eq("categoria", categoria)
        .is("excluido_em", null)
        .order("aba", { ascending: true })
        .order("linha", { ascending: true });
      if (error) throw error;
      return (data ?? []).map(aplicarOverrides);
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
      const { data, error } = await supabase.functions.invoke("base-rpv-import", { body: {} });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      return data as {
        por_modulo: Record<string, { criados: number; atualizados: number; ignorados: number }>;
        por_categoria: Record<string, number>;
        pendentes_tipo_em_branco: number;
        quarentena: number;
      };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["precat-sheet"] });
      qc.invalidateQueries({ queryKey: ["precat-sheet-state"] });
      const criados = Object.values(res.por_modulo ?? {}).reduce((sum, v) => sum + (v.criados ?? 0), 0);
      const atualizados = Object.values(res.por_modulo ?? {}).reduce((sum, v) => sum + (v.atualizados ?? 0), 0);
      toast.success(
        `Base importada: ${criados} criados, ${atualizados} atualizados, ${res.quarentena ?? 0} em quarentena`,
      );
    },
    onError: (e: any) =>
      toast.error(e?.message || "Não foi possível importar a base de RPV, alvarás e precatórios"),
  });
}

/** Salva a edição manual do registro (persistida em `overrides`). */
export function useSheetUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ registro, valores }: { registro: SheetRegistro; valores: SheetOverrides }) => {
      const { data: auth } = await supabase.auth.getUser();
      const overrides: any = { ...registro.overrides };
      for (const k of CAMPOS_EDITAVEIS) {
        if (!Object.prototype.hasOwnProperty.call(valores, k)) continue;
        overrides[k] = (valores as any)[k] ?? null;
      }
      const { error } = await supabase
        .from("precat_sheet_registros")
        .update({
          overrides,
          client_name_source: Object.prototype.hasOwnProperty.call(valores, "cliente") ? "manual" : registro.client_name_source,
          edited_at: new Date().toISOString(),
          edited_by: auth?.user?.id ?? null,
        } as any)
        .eq("id", registro.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["precat-sheet"] });
      toast.success("Registro atualizado com sucesso.");
    },
    onError: (e: any) => toast.error(e?.message || "Não foi possível salvar as alterações"),
  });
}

/** Exclusão lógica — o registro deixa de aparecer na intranet, sem apagar o histórico. */
export function useSheetDelete() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("precat_sheet_registros")
        .update({
          excluido_em: new Date().toISOString(),
          excluido_por: auth?.user?.id ?? null,
          edited_at: new Date().toISOString(),
          edited_by: auth?.user?.id ?? null,
        } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["precat-sheet"] });
      toast.success("Registro excluído");
    },
    onError: (e: any) => toast.error(e?.message || "Não foi possível excluir o registro"),
  });
}
