import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface Projeto {
  id: string;
  nome: string;
  descricao: string | null;
  responsavel_id: string;
  data_inicio: string | null;
  data_fim_estimada: string | null;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ProjetoTarefa {
  id: string;
  projeto_id: string;
  titulo: string;
  descricao: string | null;
  responsavel_id: string;
  prazo: string | null;
  prioridade: string;
  status: string;
  ordem: number;
  data_inicio: string | null;
  data_fim: string | null;
  created_at: string;
  updated_at: string;
}

export interface TarefaChecklist {
  id: string;
  tarefa_id: string;
  texto: string;
  concluido: boolean;
  ordem: number;
  created_at: string;
}

export function useProjetos() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: projetos = [], isLoading } = useQuery({
    queryKey: ["projetos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("projetos").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Projeto[];
    },
    enabled: !!user,
  });

  const createProjeto = useMutation({
    mutationFn: async (input: Partial<Projeto>) => {
      const { error } = await supabase.from("projetos").insert({ ...input, created_by: user!.id, responsavel_id: input.responsavel_id || user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projetos"] }); toast.success("Projeto criado"); },
    onError: () => toast.error("Erro ao criar projeto"),
  });

  const updateProjeto = useMutation({
    mutationFn: async ({ id, ...input }: Partial<Projeto> & { id: string }) => {
      const { error } = await supabase.from("projetos").update(input as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projetos"] }); toast.success("Projeto atualizado"); },
    onError: () => toast.error("Erro ao atualizar projeto"),
  });

  const deleteProjeto = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("projetos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projetos"] }); toast.success("Projeto removido"); },
    onError: () => toast.error("Erro ao remover projeto"),
  });

  return { projetos, isLoading, createProjeto, updateProjeto, deleteProjeto };
}

export function useProjetoTarefas(projetoId?: string) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: tarefas = [], isLoading } = useQuery({
    queryKey: ["projeto-tarefas", projetoId],
    queryFn: async () => {
      const { data, error } = await supabase.from("projeto_tarefas").select("*").eq("projeto_id", projetoId!).order("ordem", { ascending: true });
      if (error) throw error;
      return data as ProjetoTarefa[];
    },
    enabled: !!user && !!projetoId,
  });

  const createTarefa = useMutation({
    mutationFn: async (input: Partial<ProjetoTarefa>) => {
      const { error } = await supabase.from("projeto_tarefas").insert({ ...input, responsavel_id: input.responsavel_id || user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projeto-tarefas", projetoId] }); toast.success("Tarefa criada"); },
    onError: () => toast.error("Erro ao criar tarefa"),
  });

  const updateTarefa = useMutation({
    mutationFn: async ({ id, ...input }: Partial<ProjetoTarefa> & { id: string }) => {
      const { error } = await supabase.from("projeto_tarefas").update(input as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projeto-tarefas", projetoId] }); },
    onError: () => toast.error("Erro ao atualizar tarefa"),
  });

  const deleteTarefa = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("projeto_tarefas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projeto-tarefas", projetoId] }); toast.success("Tarefa removida"); },
    onError: () => toast.error("Erro ao remover tarefa"),
  });

  return { tarefas, isLoading, createTarefa, updateTarefa, deleteTarefa };
}

export function useTarefaChecklist(tarefaId?: string) {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: checklist = [], isLoading } = useQuery({
    queryKey: ["tarefa-checklist", tarefaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("tarefa_checklist").select("*").eq("tarefa_id", tarefaId!).order("ordem", { ascending: true });
      if (error) throw error;
      return data as TarefaChecklist[];
    },
    enabled: !!user && !!tarefaId,
  });

  const addItem = useMutation({
    mutationFn: async (texto: string) => {
      const { error } = await supabase.from("tarefa_checklist").insert({ tarefa_id: tarefaId!, texto, ordem: checklist.length } as any);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tarefa-checklist", tarefaId] }),
    onError: () => toast.error("Erro ao adicionar item"),
  });

  const toggleItem = useMutation({
    mutationFn: async ({ id, concluido }: { id: string; concluido: boolean }) => {
      const { error } = await supabase.from("tarefa_checklist").update({ concluido } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tarefa-checklist", tarefaId] }),
  });

  const deleteItem = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tarefa_checklist").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tarefa-checklist", tarefaId] }),
  });

  return { checklist, isLoading, addItem, toggleItem, deleteItem };
}
