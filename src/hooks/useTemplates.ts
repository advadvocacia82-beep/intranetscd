import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { normalizar } from "@/lib/modelos/texto";

export interface DocTipo {
  id: string;
  nome: string;
  slug: string;
}

export interface DocArea {
  id: string;
  nome: string;
  slug: string;
}

export interface TemplateItem {
  id: string;
  nome: string;
  slug: string;
  conteudo: string;
  tipo_id: string | null;
  area_id: string | null;
  tipo_nome: string | null;
  area_nome: string | null;
  publico: boolean;
  papel_timbrado: boolean;
  versao: number;
  updated_at: string;
  deleted_at: string | null;
  favorito: boolean;
  autor_nome: string | null;
}

export type ModoVisualizacao = "grade" | "lista";

export interface TemplateFiltros {
  busca: string;
  tipoId: string;
  areaId: string;
  favoritos: boolean;
  lixeira: boolean;
  /** true na aba "Biblioteca pública": lista apenas modelos compartilhados. */
  somentePublicos?: boolean;
}

export interface DocTemplateVersao {
  id: string;
  template_id: string;
  versao: number;
  nome: string | null;
  conteudo: string | null;
  autor_id: string | null;
  created_at: string;
}

export function useDocTipos() {
  return useQuery<DocTipo[]>({
    queryKey: ["doc-tipos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_tipos")
        .select("id, nome, slug")
        .order("ordem");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useDocAreas() {
  return useQuery<DocArea[]>({
    queryKey: ["doc-areas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_areas")
        .select("id, nome, slug")
        .order("ordem");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useTemplates(filtros: TemplateFiltros) {
  const { user } = useAuth();

  return useQuery<TemplateItem[]>({
    queryKey: [
      "doc-templates",
      {
        tipoId: filtros.tipoId,
        areaId: filtros.areaId,
        lixeira: filtros.lixeira,
        publicos: filtros.somentePublicos ?? false,
      },
      user?.id,
    ],
    queryFn: async () => {
      let query = supabase
        .from("doc_templates")
        .select(
          "id, nome, slug, conteudo, tipo_id, area_id, publico, papel_timbrado, versao, updated_at, deleted_at, doc_tipos(nome), doc_areas(nome)"
        )
        .order("updated_at", { ascending: false });

      query = filtros.lixeira ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
      if (filtros.somentePublicos) query = query.eq("publico", true);
      if (filtros.tipoId !== "__all__") query = query.eq("tipo_id", filtros.tipoId);
      if (filtros.areaId !== "__all__") query = query.eq("area_id", filtros.areaId);

      const [{ data, error }, favoritosRes] = await Promise.all([
        query,
        user
          ? supabase.from("doc_template_favoritos").select("template_id").eq("user_id", user.id)
          : Promise.resolve({ data: [], error: null } as const),
      ]);
      if (error) throw error;
      if (favoritosRes.error) throw favoritosRes.error;

      const favoritos = new Set((favoritosRes.data ?? []).map((f) => f.template_id));

      return (data ?? []).map((row): TemplateItem => {
        const tipo = row.doc_tipos as { nome: string } | null;
        const area = row.doc_areas as { nome: string } | null;
        return {
          id: row.id,
          nome: row.nome,
          slug: row.slug,
          conteudo: row.conteudo ?? "",
          tipo_id: row.tipo_id,
          area_id: row.area_id,
          tipo_nome: tipo?.nome ?? null,
          area_nome: area?.nome ?? null,
          publico: row.publico,
          papel_timbrado: row.papel_timbrado,
          versao: row.versao,
          updated_at: row.updated_at,
          deleted_at: row.deleted_at,
          favorito: favoritos.has(row.id),
        };
      });
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    select: (rows) => {
      const termo = normalizar(filtros.busca);
      return rows.filter((r) => {
        if (filtros.favoritos && !r.favorito) return false;
        if (termo && !normalizar(r.nome).includes(termo)) return false;
        return true;
      });
    },
  });
}

export function useTemplateVersoes(templateId: string | null) {
  return useQuery<DocTemplateVersao[]>({
    queryKey: ["doc-template-versoes", templateId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_template_versoes")
        .select("id, template_id, versao, nome, conteudo, autor_id, created_at")
        .eq("template_id", templateId!)
        .order("versao", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!templateId,
    refetchOnWindowFocus: false,
  });
}
