import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { slugificar } from "@/lib/modelos/texto";

function mensagemErro(erro: unknown, padrao: string): string {
  if (erro instanceof Error && erro.message) return erro.message;
  return padrao;
}

export function useTemplateMutations() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const invalidar = () => {
    qc.invalidateQueries({ queryKey: ["doc-templates"] });
    // Editor e Gerar guardam o modelo em cache próprio: sem isso, restaurar/renomear não chegava a eles.
    qc.invalidateQueries({ queryKey: ["doc-template-editor"] });
    qc.invalidateQueries({ queryKey: ["doc-template-gerar"] });
  };

  const alternarFavorito = useMutation({
    mutationFn: async ({ id, favorito }: { id: string; favorito: boolean }) => {
      if (!user) throw new Error("Sessão expirada. Entre novamente.");
      if (favorito) {
        const { error } = await supabase
          .from("doc_template_favoritos")
          .delete()
          .eq("template_id", id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("doc_template_favoritos")
          .insert({ template_id: id, user_id: user.id });
        if (error) throw error;
      }
    },
    onSuccess: invalidar,
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível atualizar o favorito.")),
  });

  const renomear = useMutation({
    mutationFn: async ({ id, nome }: { id: string; nome: string }) => {
      const { error } = await supabase
        .from("doc_templates")
        .update({ nome, updated_by: user?.id ?? null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidar();
      toast.success("Modelo renomeado.");
    },
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível renomear o modelo.")),
  });

  const duplicar = useMutation({
    mutationFn: async (id: string) => {
      const { data: original, error: erroLeitura } = await supabase
        .from("doc_templates")
        .select(
          "nome, conteudo, tipo_id, area_id, margens, marca_dagua, orientacao, papel_timbrado, usar_config_global, cabecalho_html, rodape_html, fonte_padrao, tamanho_fonte, numerar_paginas, variaveis_detectadas"
        )
        .eq("id", id)
        .single();
      if (erroLeitura) throw erroLeitura;

      const nome = `${original.nome} (cópia)`;
      const { data: novo, error } = await supabase
        .from("doc_templates")
        .insert({
          nome,
          slug: `${slugificar(original.nome)}-copia-${Date.now().toString(36)}`,
          conteudo: original.conteudo,
          tipo_id: original.tipo_id,
          area_id: original.area_id,
          margens: original.margens,
          marca_dagua: original.marca_dagua,
          orientacao: original.orientacao,
          papel_timbrado: original.papel_timbrado,
          usar_config_global: original.usar_config_global,
          cabecalho_html: original.cabecalho_html,
          rodape_html: original.rodape_html,
          fonte_padrao: original.fonte_padrao,
          tamanho_fonte: original.tamanho_fonte,
          numerar_paginas: original.numerar_paginas,
          variaveis_detectadas: original.variaveis_detectadas,
          publico: false,
          created_by: user?.id ?? null,
          updated_by: user?.id ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;
      return novo.id as string;
    },
    onSuccess: () => {
      invalidar();
      toast.success("Cópia criada.");
    },
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível duplicar o modelo.")),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("doc_templates")
        .update({ deleted_at: new Date().toISOString(), updated_by: user?.id ?? null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidar();
      toast.success("Modelo movido para a lixeira.");
    },
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível excluir o modelo.")),
  });

  const restaurar = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("doc_templates")
        .update({ deleted_at: null, updated_by: user?.id ?? null })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidar();
      toast.success("Modelo restaurado.");
    },
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível restaurar o modelo.")),
  });

  const excluirDefinitivo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("doc_templates").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidar();
      toast.success("Modelo excluído definitivamente.");
    },
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível excluir definitivamente.")),
  });

  const restaurarVersao = useMutation({
    mutationFn: async ({ templateId, versaoId }: { templateId: string; versaoId: string }) => {
      const { data: versao, error: erroLeitura } = await supabase
        .from("doc_template_versoes")
        .select("nome, conteudo")
        .eq("id", versaoId)
        .single();
      if (erroLeitura) throw erroLeitura;

      const { error } = await supabase
        .from("doc_templates")
        .update({
          nome: versao.nome ?? undefined,
          conteudo: versao.conteudo ?? "",
          updated_by: user?.id ?? null,
        })
        .eq("id", templateId);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      invalidar();
      qc.invalidateQueries({ queryKey: ["doc-template-versoes", vars.templateId] });
      toast.success("Versão restaurada.");
    },
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível restaurar a versão.")),
  });

  const criarVazio = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("doc_templates")
        .insert({
          nome: "Modelo sem título",
          slug: `modelo-${Date.now().toString(36)}`,
          conteudo: "",
          created_by: user?.id ?? null,
          updated_by: user?.id ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: invalidar,
    onError: (e) => toast.error(mensagemErro(e, "Não foi possível criar o modelo.")),
  });

  return {
    alternarFavorito,
    renomear,
    duplicar,
    excluir,
    restaurar,
    excluirDefinitivo,
    restaurarVersao,
    criarVazio,
  };
}
