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
          "id, nome, slug, conteudo, tipo_id, area_id, publico, papel_timbrado, versao, updated_at, deleted_at, created_by, doc_tipos(nome), doc_areas(nome)"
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

      // Nome do responsável: uma consulta só, para os autores presentes na lista.
      const autoresIds = [...new Set((data ?? []).map((r) => r.created_by).filter(Boolean))] as string[];
      const autores = new Map<string, string>();
      if (autoresIds.length) {
        const { data: perfis } = await supabase
          .from("profiles")
          .select("user_id, full_name")
          .in("user_id", autoresIds);
        (perfis ?? []).forEach((p) => {
          if (p.full_name) autores.set(p.user_id, p.full_name);
        });
      }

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
          autor_nome: row.created_by ? autores.get(row.created_by) ?? null : null,
        };
      });
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    // O padrão global do app é refetchOnMount:false; aqui a lista SEMPRE recarrega ao abrir,
    // senão um modelo recém-criado/editado não aparecia (ou aparecia desatualizado).
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    select: (rows) => {
      const termo = normalizar(filtros.busca);
      return rows.filter((r) => {
        if (filtros.favoritos && !r.favorito) return false;
        if (!termo) return true;
        // Busca em tempo real: nome, categoria, área, responsável e palavras do corpo.
        const alvo = normalizar(
          [
            r.nome,
            r.tipo_nome ?? "",
            r.area_nome ?? "",
            r.autor_nome ?? "",
            (r.conteudo ?? "").replace(/<[^>]*>/g, " ").slice(0, 4000),
          ].join(" ")
        );
        return termo.split(" ").every((parte) => alvo.includes(parte));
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
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        // O autosave grava versão a cada pausa: sem limite o editor baixava centenas de cópias do modelo.
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!templateId,
    refetchOnWindowFocus: false,
  });
}
