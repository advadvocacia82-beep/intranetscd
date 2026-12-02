import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface ImplantacaoBeneficio {
  id: string;
  nome_cliente: string;
  cpf_cliente: string;
  data_nascimento: string | null;
  numero_processo: string;
  tipo_acao: string;
  status_processo: string;
  acoes_realizar: string | null;
  data_decisao: string | null;
  data_implantacao: string | null;
  numero_beneficio: string | null;
  orgao_responsavel: string | null;
  responsavel_interno: string | null;
  prazo_cumprimento: string | null;
  prioridade: string;
  situacao_implantacao: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ImplantacaoObservacao {
  id: string;
  implantacao_id: string;
  texto: string;
  created_by: string;
  created_at: string;
}

export function useImplantacaoBeneficios() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["implantacao_beneficios"],
    refetchOnMount: "always", // o padrão global (false) deixava a lista sem as alterações recém-salvas
    queryFn: async () => {
      const { data, error } = await supabase
        .from("implantacao_beneficios")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as ImplantacaoBeneficio[];
    },
    enabled: !!user,
  });

  const create = useMutation({
    mutationFn: async (item: Omit<ImplantacaoBeneficio, "id" | "created_at" | "updated_at" | "created_by">) => {
      const { error } = await supabase.from("implantacao_beneficios").insert({ ...item, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["implantacao_beneficios"] }); toast.success("Registro cadastrado"); },
    onError: (e: any) => toast.error(`Erro ao cadastrar: ${e?.message ?? ""}`),
  });

  const update = useMutation({
    mutationFn: async ({ id, ...data }: Partial<ImplantacaoBeneficio> & { id: string }) => {
      const { error } = await supabase.from("implantacao_beneficios").update(data).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["implantacao_beneficios"] }); toast.success("Registro atualizado"); },
    onError: (e: any) => toast.error(`Erro ao atualizar: ${e?.message ?? ""}`),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      // Sem permissão o banco apaga 0 linhas SEM erro: antes aparecia "excluído" e o registro voltava.
      const { data, error } = await supabase.from("implantacao_beneficios").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("Você não tem permissão para excluir este registro (só quem cadastrou ou um administrador).");
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["implantacao_beneficios"] }); toast.success("Registro excluído"); },
    onError: (e: any) => toast.error(e?.message || "Erro ao excluir"),
  });

  const useObservacoes = (implantacaoId: string | null) =>
    useQuery({
      queryKey: ["implantacao_observacoes", implantacaoId],
      queryFn: async () => {
        const { data, error } = await supabase
          .from("implantacao_observacoes")
          .select("*")
          .eq("implantacao_id", implantacaoId!)
          .order("created_at", { ascending: false });
        if (error) throw error;
        return data as ImplantacaoObservacao[];
      },
      enabled: !!implantacaoId && !!user,
    });

  const addObservacao = useMutation({
    mutationFn: async ({ implantacao_id, texto }: { implantacao_id: string; texto: string }) => {
      const { error } = await supabase.from("implantacao_observacoes").insert({ implantacao_id, texto, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["implantacao_observacoes", vars.implantacao_id] });
      toast.success("Observação adicionada");
    },
    onError: (e: any) => toast.error(`Erro ao adicionar observação: ${e?.message ?? ""}`),
  });

  return { items: query.data || [], isLoading: query.isLoading, create, update, remove, useObservacoes, addObservacao };
}
