import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface CrmStage {
  id: string;
  name: string;
  slug: string;
  color: string;
  emoji: string | null;
  position: number;
  is_active: boolean;
}

export const DEFAULT_STAGE_COLOR = "#3b82f6";

export function slugify(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

/** Etapas do funil vindas do banco (nunca hardcoded no frontend). */
export function useCrmStages(includeInactive = false) {
  const qc = useQueryClient();

  const { data: stages = [], isLoading } = useQuery({
    queryKey: ["crm-pipeline-stages", includeInactive],
    queryFn: async () => {
      let q = supabase
        .from("crm_pipeline_stages")
        .select("id,name,slug,color,emoji,position,is_active")
        .order("position", { ascending: true });
      if (!includeInactive) q = q.eq("is_active", true);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as CrmStage[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["crm-pipeline-stages"] });
  };

  const createStage = useMutation({
    mutationFn: async (input: { name: string; color: string; emoji?: string; position?: number }) => {
      const name = input.name.trim();
      if (!name) throw new Error("Informe o nome da etapa");
      const base = slugify(name) || `etapa_${Date.now()}`;
      const existing = new Set(stages.map((s) => s.slug));
      let slug = base;
      let i = 2;
      while (existing.has(slug)) slug = `${base}_${i++}`;
      const position = input.position ?? (stages.at(-1)?.position ?? 0) + 1;
      const { error } = await supabase.from("crm_pipeline_stages").insert({
        name,
        slug,
        color: input.color || DEFAULT_STAGE_COLOR,
        emoji: input.emoji || null,
        position,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Etapa criada");
    },
    onError: (e: any) => toast.error(e.message || "Falha ao criar etapa"),
  });

  const updateStage = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<CrmStage> & { id: string }) => {
      const { error } = await supabase.from("crm_pipeline_stages").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success("Etapa atualizada");
    },
    onError: (e: any) => toast.error(e.message || "Falha ao atualizar etapa"),
  });

  /** Salva a nova ordem (posições 1..n) */
  const reorderStages = useMutation({
    mutationFn: async (ordered: CrmStage[]) => {
      for (let i = 0; i < ordered.length; i++) {
        const { error } = await supabase
          .from("crm_pipeline_stages")
          .update({ position: i + 1 })
          .eq("id", ordered[i].id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      invalidate();
      toast.success("Ordem das etapas salva");
    },
    onError: (e: any) => toast.error(e.message || "Falha ao salvar a ordem"),
  });

  /**
   * Exclui a etapa. Se houver leads, é obrigatório informar `moveTo`
   * (nunca apagamos leads junto com a etapa).
   */
  const deleteStage = useMutation({
    mutationFn: async ({ stage, moveTo }: { stage: CrmStage; moveTo?: string }) => {
      const { count } = await supabase
        .from("crm_leads")
        .select("id", { count: "exact", head: true })
        .eq("etapa", stage.slug);
      if ((count ?? 0) > 0) {
        if (!moveTo) throw new Error("Escolha a etapa de destino dos leads");
        const { error: moveErr } = await supabase
          .from("crm_leads")
          .update({ etapa: moveTo, stage_change_source: "manual", updated_at: new Date().toISOString() })
          .eq("etapa", stage.slug);
        if (moveErr) throw moveErr;
      }
      const { error } = await supabase.from("crm_pipeline_stages").delete().eq("id", stage.id);
      if (error) throw error;
      return count ?? 0;
    },
    onSuccess: (moved) => {
      invalidate();
      qc.invalidateQueries({ queryKey: ["crm-leads"] });
      toast.success(moved ? `Etapa excluída · ${moved} leads transferidos` : "Etapa excluída");
    },
    onError: (e: any) => toast.error(e.message || "Falha ao excluir etapa"),
  });

  return { stages, isLoading, createStage, updateStage, reorderStages, deleteStage, refetchStages: invalidate };
}

/** Contagem de leads por etapa (usada na tela de configuração). */
export function useStageLeadCounts() {
  return useQuery({
    queryKey: ["crm-stage-lead-counts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("crm_leads").select("etapa");
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data ?? []) {
        const k = (row as any).etapa ?? "—";
        counts[k] = (counts[k] ?? 0) + 1;
      }
      return counts;
    },
    staleTime: 60 * 1000,
  });
}
