import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

// Types
export interface RhDepartamento { id: string; nome: string; descricao: string | null; created_at: string; }
export interface RhColaborador {
  id: string; user_id: string | null; nome: string; cpf: string | null; rg: string | null;
  data_nascimento: string | null; telefone: string | null; email_corporativo: string | null;
  email_pessoal: string | null; endereco: string | null; cargo: string; departamento_id: string | null;
  gerente_id: string | null; data_admissao: string | null; tipo_contrato: string; salario: number | null;
  status: string; dados_bancarios: string | null; created_by: string | null; created_at: string; updated_at: string;
  advbox_user_id: number | null; setor: string | null; unidade: string | null;
  foto_url: string | null; observacoes: string | null; origem: string;
}

export interface RhVaga {
  id: string; titulo: string; descricao: string | null; requisitos: string | null;
  responsabilidades: string | null; departamento_id: string | null; tipo_contrato: string;
  faixa_salarial: string | null; data_limite: string | null; status: string;
  perguntas_customizadas: any; created_by: string; created_at: string; updated_at: string;
}
export interface RhCandidato {
  id: string; nome: string; email: string | null; telefone: string | null; linkedin: string | null;
  curriculo_url: string | null; foto_url: string | null; habilidades: string[] | null;
  observacoes: string | null; banco_talentos: boolean; created_at: string; updated_at: string;
  cidade: string | null; estado: string | null; profissao: string | null;
  experiencia_anos: number | null; area_interesse: string | null;
  favorito: boolean; notificar_vagas: boolean;
}

export interface RhAplicacao {
  id: string; candidato_id: string; vaga_id: string; etapa: string; avaliacao: number | null;
  feedback: string | null; respostas_customizadas: any; created_at: string; updated_at: string;
  rh_candidatos?: RhCandidato;
}
export interface RhOnboarding {
  id: string; colaborador_id: string; template_id: string | null; gerente_id: string | null;
  data_inicio: string; status: string; created_by: string; created_at: string; updated_at: string;
  rh_colaboradores?: RhColaborador;
}
export interface RhOnboardingTarefa {
  id: string; onboarding_id: string; titulo: string; descricao: string | null;
  responsavel_id: string | null; prazo: string | null; status: string; ordem: number; created_at: string;
}

// Departamentos
export function useDepartamentos() {
  return useQuery({ queryKey: ["rh_departamentos"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_departamentos").select("*").order("nome");
    if (error) throw error; return data as RhDepartamento[];
  }});
}
export function useCreateDepartamento() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (v: Partial<RhDepartamento>) => {
    const { error } = await supabase.from("rh_departamentos").insert(v as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_departamentos"] }); toast.success("Departamento criado!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Colaboradores
export function useColaboradores() {
  return useQuery({ queryKey: ["rh_colaboradores"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_colaboradores").select("*").order("nome");
    if (error) throw error; return data as RhColaborador[];
  }});
}
export function useCreateColaborador() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (v: Partial<RhColaborador>) => {
    if (!user?.id) throw new Error("Sessão expirada. Entre novamente para cadastrar.");
    const { error } = await supabase.from("rh_colaboradores").insert({ ...v, created_by: user.id } as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_colaboradores"] }); toast.success("Colaborador cadastrado!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateColaborador() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: Partial<RhColaborador> & { id: string }) => {
    const { error } = await supabase.from("rh_colaboradores").update(v as any).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_colaboradores"] }); toast.success("Colaborador atualizado!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useDeleteColaborador() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (id: string) => {
    const { error } = await supabase.from("rh_colaboradores").delete().eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_colaboradores"] }); toast.success("Colaborador removido!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Vagas
export function useVagas() {
  return useQuery({ queryKey: ["rh_vagas"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_vagas").select("*").order("created_at", { ascending: false });
    if (error) throw error; return data as RhVaga[];
  }});
}
export function useCreateVaga() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (v: Partial<RhVaga>) => {
    const { error } = await supabase.from("rh_vagas").insert({ ...v, created_by: user!.id } as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_vagas"] }); toast.success("Vaga criada!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateVaga() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: Partial<RhVaga> & { id: string }) => {
    const { error } = await supabase.from("rh_vagas").update(v as any).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_vagas"] }); toast.success("Vaga atualizada!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useDeleteVaga() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (id: string) => {
    const { error } = await supabase.from("rh_vagas").delete().eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_vagas"] }); toast.success("Vaga excluída!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Candidatos
export function useCandidatos(bancoTalentos?: boolean) {
  return useQuery({ queryKey: ["rh_candidatos", bancoTalentos], queryFn: async () => {
    let q = supabase.from("rh_candidatos").select("*").order("created_at", { ascending: false });
    if (bancoTalentos !== undefined) q = q.eq("banco_talentos", bancoTalentos);
    const { data, error } = await q;
    if (error) throw error; return data as RhCandidato[];
  }});
}
export function useCreateCandidato() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (v: Partial<RhCandidato>) => {
    const { data, error } = await supabase.from("rh_candidatos").insert(v as any).select().single();
    if (error) throw error; return data as RhCandidato;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_candidatos"] }); toast.success("Candidato cadastrado!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateCandidato() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: Partial<RhCandidato> & { id: string }) => {
    const { error } = await supabase.from("rh_candidatos").update(v as any).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_candidatos"] }); toast.success("Candidato atualizado!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Aplicações
export function useAplicacoes(vagaId?: string) {
  return useQuery({ queryKey: ["rh_aplicacoes", vagaId], queryFn: async () => {
    let q = supabase.from("rh_aplicacoes").select("*, rh_candidatos(*)").order("created_at", { ascending: false });
    if (vagaId) q = q.eq("vaga_id", vagaId);
    const { data, error } = await q;
    if (error) throw error; return data as RhAplicacao[];
  }});
}
export function useCreateAplicacao() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (v: Partial<RhAplicacao>) => {
    const { error } = await supabase.from("rh_aplicacoes").insert(v as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_aplicacoes"] }); toast.success("Candidato adicionado à vaga!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateAplicacao() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: Partial<RhAplicacao> & { id: string }) => {
    const { error } = await supabase.from("rh_aplicacoes").update(v as any).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_aplicacoes"] }); }, onError: (e: Error) => toast.error(e.message) });
}

// Onboardings
export function useOnboardings() {
  return useQuery({ queryKey: ["rh_onboardings"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_onboardings").select("*, rh_colaboradores(*)").order("created_at", { ascending: false });
    if (error) throw error; return data as RhOnboarding[];
  }});
}
export function useCreateOnboarding() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (v: Partial<RhOnboarding>) => {
    const { data, error } = await supabase.from("rh_onboardings").insert({ ...v, created_by: user!.id } as any).select().single();
    if (error) throw error; return data;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_onboardings"] }); toast.success("Onboarding iniciado!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateOnboarding() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: any) => {
    const { error } = await supabase.from("rh_onboardings").update(v).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_onboardings"] }); toast.success("Onboarding atualizado!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Onboarding Tarefas
export function useOnboardingTarefas(onboardingId: string) {
  return useQuery({ queryKey: ["rh_onboarding_tarefas", onboardingId], queryFn: async () => {
    const { data, error } = await supabase.from("rh_onboarding_tarefas").select("*").eq("onboarding_id", onboardingId).order("ordem");
    if (error) throw error; return data as RhOnboardingTarefa[];
  }, enabled: !!onboardingId });
}
export function useCreateOnboardingTarefa() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (v: Partial<RhOnboardingTarefa>) => {
    const { error } = await supabase.from("rh_onboarding_tarefas").insert(v as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_onboarding_tarefas"] }); toast.success("Tarefa adicionada!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateOnboardingTarefa() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: any) => {
    const { error } = await supabase.from("rh_onboarding_tarefas").update(v).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_onboarding_tarefas"] }); }, onError: (e: Error) => toast.error(e.message) });
}

// ============================================================
// Integração ADVBOX — chave única advbox_user_id
// ============================================================
export interface RhSyncRun {
  id: string; fonte: string; status: string; importados: number; atualizados: number;
  erros: number; total_advbox: number; mensagem: string | null; detalhes: any;
  started_at: string; finished_at: string | null;
}

export function useRhSyncRuns(limit = 5) {
  return useQuery({
    queryKey: ["rh_sync_runs", limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_sync_runs")
        .select("*")
        .order("started_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as RhSyncRun[];
    },
  });
}

export function useSyncRhAdvbox() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("rh-sync-advbox", { body: {} });
      if (error) throw error;
      if (data && data.ok === false) throw new Error(data.error || "Falha na sincronização");
      return data as { importados: number; atualizados: number; erros: number; total_advbox: number };
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["rh_colaboradores"] });
      qc.invalidateQueries({ queryKey: ["rh_colaboradores_detalhes"] });
      qc.invalidateQueries({ queryKey: ["rh_sync_runs"] });
      toast.success(`ADVBOX sincronizado: ${r.importados} novos, ${r.atualizados} atualizados${r.erros ? `, ${r.erros} com erro` : ""}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export interface RhColaboradorDetalhe {
  id: string; advbox_user_id: number; colaborador_id: string | null;
  data_nascimento: string | null; data_admissao: string | null; cargo: string | null;
  setor: string | null; unidade: string | null; departamento_id: string | null;
  gestor_id: string | null; telefone: string | null; email_pessoal: string | null;
  foto_url: string | null; status: string; endereco: string | null;
  documentos: any; observacoes: string | null;
}

export function useColaboradorDetalhes() {
  return useQuery({
    queryKey: ["rh_colaboradores_detalhes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("rh_colaboradores_detalhes").select("*");
      if (error) throw error;
      return (data ?? []) as unknown as RhColaboradorDetalhe[];
    },
  });
}

export function useUpsertColaboradorDetalhe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Partial<RhColaboradorDetalhe> & { advbox_user_id: number }) => {
      const { error } = await supabase
        .from("rh_colaboradores_detalhes")
        .upsert(v as any, { onConflict: "advbox_user_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rh_colaboradores_detalhes"] });
      toast.success("Dados complementares salvos!");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// Histórico do processo seletivo
export function useAplicacaoEventos(aplicacaoId?: string) {
  return useQuery({
    queryKey: ["rh_aplicacao_eventos", aplicacaoId],
    enabled: !!aplicacaoId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rh_aplicacao_eventos")
        .select("*")
        .eq("aplicacao_id", aplicacaoId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useRegistrarEtapaAplicacao() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: { aplicacao_id: string; etapa_anterior?: string | null; etapa_nova: string; observacao?: string | null; nota?: number | null }) => {
      const { error } = await supabase.from("rh_aplicacao_eventos").insert({ ...v, created_by: user?.id ?? null } as any);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rh_aplicacao_eventos"] }),
  });
}
