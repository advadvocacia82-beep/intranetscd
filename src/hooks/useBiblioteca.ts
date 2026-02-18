import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface DocPasta {
  id: string;
  nome: string;
  parent_id: string | null;
  created_by: string;
  created_at: string;
}

export interface DocArquivo {
  id: string;
  nome: string;
  tipo: string;
  pasta_id: string | null;
  file_url: string | null;
  file_name: string | null;
  file_size: number | null;
  file_type: string | null;
  conteudo: string | null;
  versao: number;
  tags: string[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DocVersao {
  id: string;
  arquivo_id: string;
  versao: number;
  file_url: string | null;
  conteudo: string | null;
  observacoes: string | null;
  created_by: string;
  created_at: string;
}

export function usePastas() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: pastas = [], isLoading } = useQuery({
    queryKey: ["doc-pastas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_pastas")
        .select("*")
        .order("nome");
      if (error) throw error;
      return data as DocPasta[];
    },
    enabled: !!user,
  });

  const createPasta = useMutation({
    mutationFn: async (input: { nome: string; parent_id?: string | null }) => {
      const { error } = await supabase.from("doc_pastas").insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc-pastas"] });
      toast.success("Pasta criada com sucesso");
    },
    onError: () => toast.error("Erro ao criar pasta"),
  });

  const deletePasta = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("doc_pastas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc-pastas"] });
      toast.success("Pasta removida");
    },
    onError: () => toast.error("Erro ao remover pasta"),
  });

  return { pastas, isLoading, createPasta, deletePasta };
}

export function useArquivos(pastaId?: string | null) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: arquivos = [], isLoading } = useQuery({
    queryKey: ["doc-arquivos", pastaId],
    queryFn: async () => {
      let query = supabase.from("doc_arquivos").select("*").order("nome");
      if (pastaId) {
        query = query.eq("pasta_id", pastaId);
      } else {
        query = query.is("pasta_id", null);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data as DocArquivo[];
    },
    enabled: !!user,
  });

  const uploadArquivo = useMutation({
    mutationFn: async (input: {
      nome: string;
      tipo: string;
      pasta_id?: string | null;
      tags?: string[];
      file: File;
    }) => {
      const path = `${user!.id}/${Date.now()}_${input.file.name}`;
      const { error: upErr } = await supabase.storage
        .from("documentos-biblioteca")
        .upload(path, input.file);
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage
        .from("documentos-biblioteca")
        .getPublicUrl(path);
      const { error } = await supabase.from("doc_arquivos").insert({
        nome: input.nome,
        tipo: input.tipo,
        pasta_id: input.pasta_id || null,
        tags: input.tags || [],
        file_url: urlData.publicUrl,
        file_name: input.file.name,
        file_size: input.file.size,
        file_type: input.file.type,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc-arquivos"] });
      toast.success("Arquivo enviado com sucesso");
    },
    onError: () => toast.error("Erro ao enviar arquivo"),
  });

  const createTemplate = useMutation({
    mutationFn: async (input: {
      nome: string;
      pasta_id?: string | null;
      conteudo: string;
    }) => {
      const { error } = await supabase.from("doc_arquivos").insert({
        nome: input.nome,
        tipo: "Template",
        pasta_id: input.pasta_id || null,
        conteudo: input.conteudo,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc-arquivos"] });
      toast.success("Template criado com sucesso");
    },
    onError: () => toast.error("Erro ao criar template"),
  });

  const deleteArquivo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("doc_arquivos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["doc-arquivos"] });
      toast.success("Arquivo removido");
    },
    onError: () => toast.error("Erro ao remover arquivo"),
  });

  return { arquivos, isLoading, uploadArquivo, createTemplate, deleteArquivo };
}

export function useVersoes(arquivoId: string) {
  const { data: versoes = [], isLoading } = useQuery({
    queryKey: ["doc-versoes", arquivoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doc_versoes")
        .select("*")
        .eq("arquivo_id", arquivoId)
        .order("versao", { ascending: false });
      if (error) throw error;
      return data as DocVersao[];
    },
    enabled: !!arquivoId,
  });
  return { versoes, isLoading };
}
