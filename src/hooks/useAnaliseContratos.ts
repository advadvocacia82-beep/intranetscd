import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

export type AnaliseStatus = "pendente" | "em_analise" | "concluido" | "erro";
export type NivelRisco = "baixo" | "medio" | "alto" | null;

export interface AnaliseContrato {
  id: string;
  user_id: string;
  file_name: string;
  file_size: number | null;
  status: AnaliseStatus;
  resultado: string | null;
  nivel_risco: NivelRisco;
  clausulas_risco: number;
  created_at: string;
  updated_at: string;
}

export function useAnaliseContratos() {
  const { user } = useAuth();
  const [analises, setAnalises] = useState<AnaliseContrato[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAnalises = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("analises_contratos")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      toast({ title: "Erro", description: "Não foi possível carregar as análises.", variant: "destructive" });
    } else {
      setAnalises((data as AnaliseContrato[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAnalises();
  }, [user]);

  const createAnalise = async (fileName: string, fileSize?: number): Promise<string | null> => {
    if (!user) return null;
    const { data, error } = await supabase
      .from("analises_contratos")
      .insert({ user_id: user.id, file_name: fileName, file_size: fileSize ?? null, status: "pendente" })
      .select()
      .single();

    if (error || !data) {
      toast({ title: "Erro", description: "Não foi possível registrar a análise.", variant: "destructive" });
      return null;
    }
    await fetchAnalises();
    return data.id;
  };

  const updateAnalise = async (
    id: string,
    updates: Partial<Pick<AnaliseContrato, "status" | "resultado" | "nivel_risco" | "clausulas_risco">>
  ) => {
    const { error } = await supabase
      .from("analises_contratos")
      .update(updates)
      .eq("id", id);

    if (error) {
      toast({ title: "Erro", description: "Não foi possível atualizar a análise.", variant: "destructive" });
    } else {
      await fetchAnalises();
    }
  };

  const deleteAnalise = async (id: string) => {
    const { error } = await supabase.from("analises_contratos").delete().eq("id", id);
    if (error) {
      toast({ title: "Erro", description: "Não foi possível excluir.", variant: "destructive" });
    } else {
      toast({ title: "Excluído", description: "Análise removida com sucesso." });
      await fetchAnalises();
    }
  };

  const getAnalise = async (id: string): Promise<AnaliseContrato | null> => {
    const { data, error } = await supabase
      .from("analises_contratos")
      .select("*")
      .eq("id", id)
      .single();
    if (error) return null;
    return data as AnaliseContrato;
  };

  return { analises, loading, createAnalise, updateAnalise, deleteAnalise, getAnalise, refetch: fetchAnalises };
}
