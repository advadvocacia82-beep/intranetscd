import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface ObSetor {
  id: string; slug: string; nome: string; cor_hex: string | null; descricao: string | null;
  ordem: number; status: string; pendencias: string | null; sistemas: string | null;
}
export interface ObPassagem {
  id: string; de_setor: string; entrega: string; para_setor: string; ordem: number;
}
export interface ObModulo {
  id: string; slug: string; titulo: string; descricao: string | null; setor_id: string | null;
  ordem: number; status: string; publicado: boolean; pendencias: string | null;
}
export interface ObAula {
  id: string; modulo_id: string; slug: string; titulo: string; resumo: string | null;
  ordem: number; status: string; publicado: boolean; pendencias: string | null;
  fluxo_anterior_label: string | null; fluxo_anterior_slug: string | null;
  fluxo_proxima_label: string | null; fluxo_proxima_slug: string | null;
}
export interface ObBloco {
  id: string; aula_id: string; tipo: string; titulo: string | null; conteudo: string | null;
  itens: string[] | null; ordem: number; status: string;
}
export interface ObDecisao {
  id: string; setor_id: string | null; aula_id: string | null; pergunta: string;
  caminhos: { resposta: string; acao: string }[]; status: string; pendencias: string | null; ordem: number;
}
export interface ObExercicio {
  id: string; aula_id: string; enunciado: string; opcoes: string[]; correta: number;
  explicacao: string | null; ordem: number;
}
export interface ObQuizPergunta {
  id: string; modulo_id: string; pergunta: string; opcoes: string[]; correta: number;
  explicacao: string | null; ordem: number;
}
export interface ObTrilha {
  id: string; slug: string; nome: string; descricao: string | null; cargo: string | null;
  nucleo_comum: boolean; status: string; ordem: number;
}
export interface ObProgresso {
  id: string; user_id: string; aula_id: string; concluida: boolean;
  checklist: Record<string, boolean> | null; concluida_em: string | null;
}

export function useObSetores() {
  return useQuery({
    queryKey: ["ob_setores"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_setores").select("*").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as ObSetor[];
    },
  });
}

export function useObPassagens() {
  return useQuery({
    queryKey: ["ob_passagens"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_passagens").select("*").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as ObPassagem[];
    },
  });
}

export function useObModulos() {
  return useQuery({
    queryKey: ["ob_modulos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_modulos").select("*").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as ObModulo[];
    },
  });
}

export function useObAulas() {
  return useQuery({
    queryKey: ["ob_aulas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_aulas").select("*").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as ObAula[];
    },
  });
}

export function useObAulaBySlug(slug?: string) {
  return useQuery({
    queryKey: ["ob_aula", slug],
    enabled: !!slug,
    queryFn: async () => {
      const { data: aula, error } = await supabase
        .from("ob_aulas").select("*").eq("slug", slug!).maybeSingle();
      if (error) throw error;
      if (!aula) return null;
      const aulaId = (aula as any).id as string;
      const [blocos, exercicios, decisoes] = await Promise.all([
        supabase.from("ob_aula_blocos").select("*").eq("aula_id", aulaId).order("ordem"),
        supabase.from("ob_exercicios").select("*").eq("aula_id", aulaId).order("ordem"),
        supabase.from("ob_decisoes").select("*").eq("aula_id", aulaId).order("ordem"),
      ]);
      return {
        aula: aula as unknown as ObAula,
        blocos: (blocos.data || []) as unknown as ObBloco[],
        exercicios: (exercicios.data || []) as unknown as ObExercicio[],
        decisoes: (decisoes.data || []) as unknown as ObDecisao[],
      };
    },
  });
}

export function useObDecisoes() {
  return useQuery({
    queryKey: ["ob_decisoes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_decisoes").select("*").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as ObDecisao[];
    },
  });
}

export function useObQuiz(moduloId?: string) {
  return useQuery({
    queryKey: ["ob_quiz", moduloId],
    enabled: !!moduloId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ob_quiz_perguntas").select("*").eq("modulo_id", moduloId!).order("ordem");
      if (error) throw error;
      return (data || []) as unknown as ObQuizPergunta[];
    },
  });
}

export function useObTrilhas() {
  return useQuery({
    queryKey: ["ob_trilhas"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_trilhas").select("*").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as ObTrilha[];
    },
  });
}

export function useObTrilhaModulos() {
  return useQuery({
    queryKey: ["ob_trilha_modulos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ob_trilha_modulos").select("trilha_id, modulo_id, ordem").order("ordem");
      if (error) throw error;
      return (data || []) as unknown as { trilha_id: string; modulo_id: string; ordem: number }[];
    },
  });
}

export function useObProgresso() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["ob_progresso", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_progresso").select("*").eq("user_id", user!.id);
      if (error) throw error;
      return (data || []) as unknown as ObProgresso[];
    },
  });
}

export function useObMinhasAtribuicoes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["ob_atribuicoes", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("ob_atribuicoes").select("trilha_id").eq("user_id", user!.id);
      if (error) throw error;
      return (data || []) as unknown as { trilha_id: string }[];
    },
  });
}

export function useSalvarProgresso() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: { aula_id: string; concluida?: boolean; checklist?: Record<string, boolean> }) => {
      const payload: Record<string, unknown> = { user_id: user!.id, aula_id: v.aula_id };
      if (v.concluida !== undefined) {
        payload.concluida = v.concluida;
        payload.concluida_em = v.concluida ? new Date().toISOString() : null;
      }
      if (v.checklist !== undefined) payload.checklist = v.checklist;
      const { error } = await supabase
        .from("ob_progresso")
        .upsert(payload as any, { onConflict: "user_id,aula_id" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ob_progresso"] }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRegistrarTentativaQuiz() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (v: { modulo_id: string; nota: number; aprovado: boolean; respostas: unknown }) => {
      const { error } = await supabase
        .from("ob_quiz_tentativas")
        .insert({ ...v, user_id: user!.id } as any);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ob_quiz_tentativas"] }),
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useObTentativas() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["ob_quiz_tentativas", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ob_quiz_tentativas").select("modulo_id, nota, aprovado, created_at").eq("user_id", user!.id);
      if (error) throw error;
      return (data || []) as unknown as { modulo_id: string; nota: number; aprovado: boolean; created_at: string }[];
    },
  });
}
