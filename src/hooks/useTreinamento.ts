import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface RhCurso {
  id: string; titulo: string; descricao: string | null; instrutor: string | null;
  duracao_horas: number; area: string; material_url: string | null; status: string;
  created_by: string; created_at: string; updated_at: string;
}
export interface RhCursoModulo {
  id: string; curso_id: string; titulo: string; descricao: string | null;
  ordem: number; duracao_minutos: number; created_at: string;
}
export interface RhTrilha {
  id: string; nome: string; descricao: string | null; departamento_id: string | null;
  status: string; created_by: string; created_at: string; updated_at: string;
}
export interface RhTrilhaCurso {
  id: string; trilha_id: string; curso_id: string; ordem: number; created_at: string;
  rh_cursos?: RhCurso;
}
export interface RhInscricao {
  id: string; user_id: string; curso_id: string; status: string; progresso: number;
  data_conclusao: string | null; created_at: string; updated_at: string;
  rh_cursos?: RhCurso;
}
export interface RhCertificacao {
  id: string; user_id: string; curso_id: string | null; nome: string; tipo: string;
  data_emissao: string; data_validade: string | null; url_certificado: string | null;
  created_at: string; rh_cursos?: RhCurso | null;
}

// Cursos
export function useCursos() {
  return useQuery({ queryKey: ["rh_cursos"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_cursos").select("*").order("titulo");
    if (error) throw error; return data as RhCurso[];
  }});
}
export function useCreateCurso() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (v: Partial<RhCurso>) => {
    const { error } = await supabase.from("rh_cursos").insert({ ...v, created_by: user!.id } as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_cursos"] }); toast.success("Curso criado!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateCurso() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: Partial<RhCurso> & { id: string }) => {
    const { error } = await supabase.from("rh_cursos").update(v as any).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_cursos"] }); toast.success("Curso atualizado!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useDeleteCurso() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async (id: string) => {
    const { error } = await supabase.from("rh_cursos").delete().eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_cursos"] }); toast.success("Curso excluído!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Módulos
export function useCursoModulos(cursoId: string) {
  return useQuery({ queryKey: ["rh_curso_modulos", cursoId], queryFn: async () => {
    const { data, error } = await supabase.from("rh_curso_modulos").select("*").eq("curso_id", cursoId).order("ordem");
    if (error) throw error; return data as RhCursoModulo[];
  }, enabled: !!cursoId });
}

// Inscrições
export function useMinhasInscricoes() {
  const { user } = useAuth();
  return useQuery({ queryKey: ["rh_inscricoes", user?.id], queryFn: async () => {
    const { data, error } = await supabase.from("rh_inscricoes").select("*, rh_cursos(*)").eq("user_id", user!.id).order("created_at", { ascending: false });
    if (error) throw error; return data as RhInscricao[];
  }, enabled: !!user });
}
export function useInscreverCurso() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (cursoId: string) => {
    const { error } = await supabase.from("rh_inscricoes").insert({ user_id: user!.id, curso_id: cursoId } as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_inscricoes"] }); toast.success("Inscrito com sucesso!"); }, onError: (e: Error) => toast.error(e.message) });
}
export function useUpdateInscricao() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: async ({ id, ...v }: Partial<RhInscricao> & { id: string }) => {
    const { error } = await supabase.from("rh_inscricoes").update(v as any).eq("id", id);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_inscricoes"] }); }, onError: (e: Error) => toast.error(e.message) });
}

// Trilhas
export function useTrilhas() {
  return useQuery({ queryKey: ["rh_trilhas"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_trilhas").select("*").order("nome");
    if (error) throw error; return data as RhTrilha[];
  }});
}
export function useTrilhaCursos(trilhaId: string) {
  return useQuery({ queryKey: ["rh_trilha_cursos", trilhaId], queryFn: async () => {
    const { data, error } = await supabase.from("rh_trilha_cursos").select("*, rh_cursos(*)").eq("trilha_id", trilhaId).order("ordem");
    if (error) throw error; return data as RhTrilhaCurso[];
  }, enabled: !!trilhaId });
}
export function useCreateTrilha() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (v: Partial<RhTrilha>) => {
    const { error } = await supabase.from("rh_trilhas").insert({ ...v, created_by: user!.id } as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_trilhas"] }); toast.success("Trilha criada!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Certificações
export function useMinhasCertificacoes() {
  const { user } = useAuth();
  return useQuery({ queryKey: ["rh_certificacoes", user?.id], queryFn: async () => {
    const { data, error } = await supabase.from("rh_certificacoes").select("*, rh_cursos(*)").eq("user_id", user!.id).order("data_emissao", { ascending: false });
    if (error) throw error; return data as RhCertificacao[];
  }, enabled: !!user });
}
export function useCreateCertificacao() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (v: Partial<RhCertificacao>) => {
    const { error } = await supabase.from("rh_certificacoes").insert({ ...v, user_id: user!.id } as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_certificacoes"] }); toast.success("Certificação adicionada!"); }, onError: (e: Error) => toast.error(e.message) });
}

// Mensagens de aniversário
export function useAniversarioMensagens(destinatarioId?: string) {
  return useQuery({ queryKey: ["rh_aniversario_mensagens", destinatarioId], queryFn: async () => {
    let q = supabase.from("rh_aniversario_mensagens").select("*").order("created_at", { ascending: false });
    if (destinatarioId) q = q.eq("destinatario_id", destinatarioId);
    const { data, error } = await q;
    if (error) throw error; return data;
  }});
}
export function useEnviarMensagemAniversario() {
  const qc = useQueryClient(); const { user } = useAuth();
  return useMutation({ mutationFn: async (v: { destinatario_id: string; mensagem: string }) => {
    const { error } = await supabase.from("rh_aniversario_mensagens").insert({ ...v, remetente_id: user!.id } as any);
    if (error) throw error;
  }, onSuccess: () => { qc.invalidateQueries({ queryKey: ["rh_aniversario_mensagens"] }); toast.success("Mensagem enviada!"); }, onError: (e: Error) => toast.error(e.message) });
}
