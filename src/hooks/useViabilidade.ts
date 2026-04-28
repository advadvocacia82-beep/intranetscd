import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";

export type ViabilidadeStatus = "pendente" | "em_analise" | "viavel" | "inviavel";
export type ViabilidadeRecomendacao = "viavel" | "inviavel" | "necessita_mais_dados" | null;

export interface ViabilidadeCliente {
  id: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  nome: string;
  cpf: string;
  data_nascimento: string | null;
  telefone: string | null;
  email: string | null;
  endereco: string | null;
  tipo_pessoa: string | null;
  rg: string | null;
  profissao: string | null;
  estado_civil: string | null;
  como_conheceu: string | null;
  tipo_acao: string | null;
  descricao_caso: string | null;
  titulo: string | null;
  status: ViabilidadeStatus;
  parecer_viabilidade: string | null;
  recomendacao: ViabilidadeRecomendacao;
  modelo_usado: string | null;
  analise_realizada_em: string | null;
  documentos: string[] | null;
  observacoes: string | null;
  advbox_customer_id: string | null;
}

export function useViabilidade() {
  const { user } = useAuth();
  const [clientes, setClientes] = useState<ViabilidadeCliente[]>([]);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("viabilidade_clientes" as any)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) {
      console.error(error);
      toast({ title: "Erro", description: "Não foi possível carregar análises.", variant: "destructive" });
    } else {
      setClientes((data as unknown as ViabilidadeCliente[]) || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const create = async (payload: Partial<ViabilidadeCliente>) => {
    if (!user) return null;
    const { data, error } = await supabase
      .from("viabilidade_clientes" as any)
      .insert({ ...payload, created_by: user.id } as any)
      .select()
      .single();
    if (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      return null;
    }
    await fetch();
    return data as unknown as ViabilidadeCliente;
  };

  const update = async (id: string, patch: Partial<ViabilidadeCliente>) => {
    const { error } = await supabase.from("viabilidade_clientes" as any).update(patch as any).eq("id", id);
    if (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      return false;
    }
    await fetch();
    return true;
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("viabilidade_clientes" as any).delete().eq("id", id);
    if (error) {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
      return false;
    }
    await fetch();
    return true;
  };

  return { clientes, loading, refetch: fetch, create, update, remove };
}
