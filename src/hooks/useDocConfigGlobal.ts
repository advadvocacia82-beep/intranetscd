import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CONFIG_PADRAO,
  lerMargens,
  type ConfigDocumento,
} from "@/lib/modelos/configDocumento";

export interface ConfigGlobalRegistro extends ConfigDocumento {
  id: string | null;
}

/** Configuração documental do escritório (linha única em doc_config_global). */
export function useDocConfigGlobal() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const query = useQuery<ConfigGlobalRegistro>({
    queryKey: ["doc-config-global"],
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_config_global")
        .select(
          "id, cabecalho_html, rodape_html, timbre_url, logo_url, margens, fonte_padrao, tamanho_fonte, numerar_paginas, formatacao_v2, alinhamento_padrao, entrelinha_padrao, espaco_antes_pt, espaco_depois_pt, recuo_primeira_linha_cm"
        )
        .order("created_at")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { id: null, ...CONFIG_PADRAO };
      return {
        id: data.id as string,
        cabecalho_html: data.cabecalho_html ?? "",
        rodape_html: data.rodape_html ?? "",
        timbre_url: data.timbre_url ?? null,
        logo_url: data.logo_url ?? null,
        margens: lerMargens(data.margens),
        fonte_padrao: data.fonte_padrao || CONFIG_PADRAO.fonte_padrao,
        tamanho_fonte: data.tamanho_fonte || CONFIG_PADRAO.tamanho_fonte,
        numerar_paginas: !!data.numerar_paginas,
        formatacao_v2: !!data.formatacao_v2,
        alinhamento_padrao:
          (data.alinhamento_padrao as ConfigDocumento["alinhamento_padrao"]) ||
          CONFIG_PADRAO.alinhamento_padrao,
        entrelinha_padrao: Number(data.entrelinha_padrao ?? CONFIG_PADRAO.entrelinha_padrao),
        espaco_antes_pt: Number(data.espaco_antes_pt ?? CONFIG_PADRAO.espaco_antes_pt),
        espaco_depois_pt: Number(data.espaco_depois_pt ?? CONFIG_PADRAO.espaco_depois_pt),
        recuo_primeira_linha_cm: Number(
          data.recuo_primeira_linha_cm ?? CONFIG_PADRAO.recuo_primeira_linha_cm
        ),
      };
    },
  });

  const salvar = useMutation({
    mutationFn: async (valores: ConfigDocumento & { aplicarATodos?: boolean }) => {
      const payload = {
        cabecalho_html: valores.cabecalho_html || null,
        rodape_html: valores.rodape_html || null,
        timbre_url: valores.timbre_url || null,
        logo_url: valores.logo_url || null,
        margens: valores.margens as unknown as Record<string, number>,
        fonte_padrao: valores.fonte_padrao,
        tamanho_fonte: valores.tamanho_fonte,
        numerar_paginas: valores.numerar_paginas,
        formatacao_v2: valores.formatacao_v2,
        alinhamento_padrao: valores.alinhamento_padrao,
        entrelinha_padrao: valores.entrelinha_padrao,
        espaco_antes_pt: valores.espaco_antes_pt,
        espaco_depois_pt: valores.espaco_depois_pt,
        recuo_primeira_linha_cm: valores.recuo_primeira_linha_cm,
        updated_by: user?.id ?? null,
      };

      const id = query.data?.id ?? null;
      if (id) {
        const { error } = await supabase.from("doc_config_global").update(payload).eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("doc_config_global").insert(payload);
        if (error) throw error;
      }

      if (valores.aplicarATodos) {
        const { error } = await supabase
          .from("doc_templates")
          .update({ usar_config_global: true, updated_by: user?.id ?? null })
          .is("deleted_at", null);
        if (error) throw error;
      }
    },
    onSuccess: (_r, valores) => {
      qc.invalidateQueries({ queryKey: ["doc-config-global"] });
      qc.invalidateQueries({ queryKey: ["doc-templates"] });
      qc.invalidateQueries({ queryKey: ["doc-template-editor"] });
      toast.success(
        valores.aplicarATodos
          ? "Padrão do escritório salvo e aplicado a todos os modelos."
          : "Padrão do escritório salvo."
      );
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar a configuração."),
  });

  return { config: query.data, carregando: query.isLoading, salvar };
}
