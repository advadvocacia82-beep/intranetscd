import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface AvaliacaoCiclo {
  id: string;
  nome: string;
  descricao: string | null;
  periodo_inicio: string;
  periodo_fim: string;
  prazo_autoavaliacao: string | null;
  prazo_gestor: string | null;
  prazo_feedback360: string | null;
  modelo: string;
  status: string;
  instrucoes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface AvaliacaoParticipante {
  id: string;
  ciclo_id: string;
  user_id: string;
  papel: string;
  created_at: string;
}

export interface Avaliacao {
  id: string;
  ciclo_id: string;
  avaliado_id: string;
  avaliador_id: string;
  tipo: string;
  status: string;
  respostas: any;
  pontuacao_geral: number | null;
  comentario_geral: string | null;
  created_at: string;
  updated_at: string;
}

export interface AvaliacaoPDI {
  id: string;
  avaliacao_id: string;
  area_melhoria: string;
  acao_sugerida: string;
  prazo: string | null;
  recursos: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

// Ciclos
export function useCiclos() {
  return useQuery({
    queryKey: ["avaliacao_ciclos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_ciclos")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as AvaliacaoCiclo[];
    },
  });
}

export function useCicloById(id: string) {
  return useQuery({
    queryKey: ["avaliacao_ciclos", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_ciclos")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as AvaliacaoCiclo;
    },
    enabled: !!id,
  });
}

export function useCreateCiclo() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: Partial<AvaliacaoCiclo>) => {
      const { data, error } = await supabase
        .from("avaliacao_ciclos")
        .insert({ ...v, created_by: user!.id } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["avaliacao_ciclos"] });
      toast.success("Ciclo criado com sucesso!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateCiclo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...v }: Partial<AvaliacaoCiclo> & { id: string }) => {
      const { error } = await supabase
        .from("avaliacao_ciclos")
        .update(v as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["avaliacao_ciclos"] });
      toast.success("Ciclo atualizado!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Participantes
export function useParticipantes(cicloId: string) {
  return useQuery({
    queryKey: ["avaliacao_participantes", cicloId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_participantes")
        .select("*")
        .eq("ciclo_id", cicloId);
      if (error) throw error;
      return data as AvaliacaoParticipante[];
    },
    enabled: !!cicloId,
  });
}

export function useAddParticipantes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (items: Partial<AvaliacaoParticipante>[]) => {
      const { error } = await supabase
        .from("avaliacao_participantes")
        .insert(items as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["avaliacao_participantes"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Avaliações
export function useAvaliacoes(cicloId?: string) {
  return useQuery({
    queryKey: ["avaliacoes", cicloId],
    queryFn: async () => {
      let q = supabase.from("avaliacoes").select("*").order("created_at", { ascending: false });
      if (cicloId) q = q.eq("ciclo_id", cicloId);
      const { data, error } = await q;
      if (error) throw error;
      return data as Avaliacao[];
    },
  });
}

export function useAvaliacaoById(id: string) {
  return useQuery({
    queryKey: ["avaliacoes", "detail", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacoes")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data as Avaliacao;
    },
    enabled: !!id,
  });
}

export function useCreateAvaliacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Partial<Avaliacao>) => {
      const { data, error } = await supabase
        .from("avaliacoes")
        .insert(v as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["avaliacoes"] });
      toast.success("Avaliação criada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateAvaliacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...v }: Partial<Avaliacao> & { id: string }) => {
      const { error } = await supabase
        .from("avaliacoes")
        .update(v as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["avaliacoes"] });
      toast.success("Avaliação atualizada!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// PDIs
export function usePDIs(avaliacaoId: string) {
  return useQuery({
    queryKey: ["avaliacao_pdis", avaliacaoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_pdis")
        .select("*")
        .eq("avaliacao_id", avaliacaoId)
        .order("created_at");
      if (error) throw error;
      return data as AvaliacaoPDI[];
    },
    enabled: !!avaliacaoId,
  });
}

export function useCreatePDI() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Partial<AvaliacaoPDI>) => {
      const { error } = await supabase
        .from("avaliacao_pdis")
        .insert(v as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["avaliacao_pdis"] });
      toast.success("PDI adicionado!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdatePDI() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...v }: Partial<AvaliacaoPDI> & { id: string }) => {
      const { error } = await supabase
        .from("avaliacao_pdis")
        .update(v as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["avaliacao_pdis"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
