import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface WikiCategoria {
  id: string;
  nome: string;
  descricao: string | null;
  parent_id: string | null;
  ordem: number;
  created_at: string;
}

export interface WikiArtigo {
  id: string;
  titulo: string;
  conteudo: string;
  categoria_id: string | null;
  tags: string[];
  autor_id: string;
  status: string;
  visualizacoes: number;
  created_at: string;
  updated_at: string;
  wiki_categorias?: WikiCategoria;
}

export function useWikiCategorias() {
  return useQuery({
    queryKey: ["wiki_categorias"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wiki_categorias").select("*").order("ordem");
      if (error) throw error;
      return data as WikiCategoria[];
    },
  });
}

export function useWikiArtigos(categoriaId?: string) {
  return useQuery({
    queryKey: ["wiki_artigos", categoriaId],
    queryFn: async () => {
      let q = supabase.from("wiki_artigos").select("*, wiki_categorias(*)").eq("status", "publicado").order("updated_at", { ascending: false });
      if (categoriaId) q = q.eq("categoria_id", categoriaId);
      const { data, error } = await q;
      if (error) throw error;
      return data as WikiArtigo[];
    },
  });
}

export function useWikiArtigo(id: string) {
  return useQuery({
    queryKey: ["wiki_artigo", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("wiki_artigos").select("*, wiki_categorias(*)").eq("id", id).single();
      if (error) throw error;
      // Increment views
      await supabase.from("wiki_artigos").update({ visualizacoes: (data.visualizacoes || 0) + 1 } as any).eq("id", id);
      return data as WikiArtigo;
    },
    enabled: !!id,
  });
}

export function useCreateWikiArtigo() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: Partial<WikiArtigo>) => {
      const { data, error } = await supabase.from("wiki_artigos").insert({ ...v, autor_id: user!.id } as any).select().single();
      if (error) throw error;
      return data as WikiArtigo;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wiki_artigos"] });
      toast.success("Artigo publicado!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateWikiArtigo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...v }: Partial<WikiArtigo> & { id: string }) => {
      const { error } = await supabase.from("wiki_artigos").update(v as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["wiki_artigos"] });
      qc.invalidateQueries({ queryKey: ["wiki_artigo", vars.id] });
      toast.success("Artigo atualizado!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteWikiArtigo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("wiki_artigos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wiki_artigos"] });
      toast.success("Artigo excluído!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateWikiCategoria() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Partial<WikiCategoria>) => {
      const { error } = await supabase.from("wiki_categorias").insert(v as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wiki_categorias"] });
      toast.success("Categoria criada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
