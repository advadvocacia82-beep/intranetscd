import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

// Contratos
export function useContratosHonorarios() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: contratos = [], isLoading } = useQuery({
    queryKey: ["contratos-honorarios"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contratos_honorarios")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const createContrato = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("contratos_honorarios").insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contratos-honorarios"] });
      toast.success("Contrato criado com sucesso");
    },
    onError: () => toast.error("Erro ao criar contrato"),
  });

  const updateContrato = useMutation({
    mutationFn: async ({ id, ...input }: any) => {
      const { error } = await supabase.from("contratos_honorarios").update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contratos-honorarios"] });
      toast.success("Contrato atualizado");
    },
    onError: () => toast.error("Erro ao atualizar contrato"),
  });

  const deleteContrato = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contratos_honorarios").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contratos-honorarios"] });
      toast.success("Contrato removido");
    },
    onError: () => toast.error("Erro ao remover contrato"),
  });

  return { contratos, isLoading, createContrato, updateContrato, deleteContrato };
}

// Procurações
export function useProcuracoes() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: procuracoes = [], isLoading } = useQuery({
    queryKey: ["procuracoes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("procuracoes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const createProcuracao = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("procuracoes").insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["procuracoes"] });
      toast.success("Procuração criada com sucesso");
    },
    onError: () => toast.error("Erro ao criar procuração"),
  });

  const deleteProcuracao = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("procuracoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["procuracoes"] });
      toast.success("Procuração removida");
    },
    onError: () => toast.error("Erro ao remover procuração"),
  });

  return { procuracoes, isLoading, createProcuracao, deleteProcuracao };
}

// Declarações de Justiça Gratuita
export function useDeclaracoesJusticaGratuita() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: declaracoes = [], isLoading } = useQuery({
    queryKey: ["declaracoes-justica-gratuita"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("declaracoes_justica_gratuita")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const createDeclaracao = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("declaracoes_justica_gratuita").insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["declaracoes-justica-gratuita"] });
      toast.success("Declaração gerada com sucesso");
    },
    onError: () => toast.error("Erro ao gerar declaração"),
  });

  const deleteDeclaracao = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("declaracoes_justica_gratuita").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["declaracoes-justica-gratuita"] });
      toast.success("Declaração removida");
    },
    onError: () => toast.error("Erro ao remover declaração"),
  });

  return { declaracoes, isLoading, createDeclaracao, deleteDeclaracao };
}

// Substabelecimentos
export function useSubstabelecimentos() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: substabelecimentos = [], isLoading } = useQuery({
    queryKey: ["substabelecimentos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("substabelecimentos")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const createSubstabelecimento = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("substabelecimentos").insert({ ...input, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["substabelecimentos"] });
      toast.success("Substabelecimento gerado com sucesso");
    },
    onError: () => toast.error("Erro ao gerar substabelecimento"),
  });

  const deleteSubstabelecimento = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("substabelecimentos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["substabelecimentos"] });
      toast.success("Substabelecimento removido");
    },
    onError: () => toast.error("Erro ao remover substabelecimento"),
  });

  return { substabelecimentos, isLoading, createSubstabelecimento, deleteSubstabelecimento };
}

// Recibos e Notas
export function useRecibosNotas() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: recibos = [], isLoading } = useQuery({
    queryKey: ["recibos-notas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("recibos_notas")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const createRecibo = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("recibos_notas").insert({ ...input, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recibos-notas"] });
      toast.success("Documento gerado com sucesso");
    },
    onError: () => toast.error("Erro ao gerar documento"),
  });

  const deleteRecibo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("recibos_notas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recibos-notas"] });
      toast.success("Documento removido");
    },
    onError: () => toast.error("Erro ao remover documento"),
  });

  return { recibos, isLoading, createRecibo, deleteRecibo };
}

// Templates de Contratos
export function useTemplatesContratos() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ["templates-contratos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("templates_contratos")
        .select("*")
        .eq("ativo", true)
        .order("nome");
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const { data: contratosGerados = [], isLoading: isLoadingGerados } = useQuery({
    queryKey: ["contratos-gerados"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contratos_gerados")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const createContratoGerado = useMutation({
    mutationFn: async (input: any) => {
      const { error } = await supabase.from("contratos_gerados").insert({ ...input, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contratos-gerados"] });
      toast.success("Contrato gerado com sucesso");
    },
    onError: () => toast.error("Erro ao gerar contrato"),
  });

  const deleteContratoGerado = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("contratos_gerados").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contratos-gerados"] });
      toast.success("Contrato removido");
    },
    onError: () => toast.error("Erro ao remover contrato"),
  });

  return { templates, isLoading, contratosGerados, isLoadingGerados, createContratoGerado, deleteContratoGerado };
}
