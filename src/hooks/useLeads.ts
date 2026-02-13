import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface Lead {
  id: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  origem: string;
  status: string;
  pontuacao: number;
  responsavel_id: string | null;
  observacoes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface LeadInsert {
  nome: string;
  email?: string;
  telefone?: string;
  origem?: string;
  status?: string;
  pontuacao?: number;
  responsavel_id?: string;
  observacoes?: string;
}

export interface LeadInteracao {
  id: string;
  lead_id: string;
  tipo: string;
  descricao: string;
  responsavel_id: string;
  created_at: string;
}

export const LEAD_STATUSES = [
  { value: "novo", label: "Novo", color: "bg-blue-500" },
  { value: "qualificado", label: "Qualificado", color: "bg-purple-500" },
  { value: "em_contato", label: "Em Contato", color: "bg-yellow-500" },
  { value: "proposta_enviada", label: "Proposta Enviada", color: "bg-orange-500" },
  { value: "convertido", label: "Convertido", color: "bg-green-500" },
  { value: "perdido", label: "Perdido", color: "bg-red-500" },
];

export const LEAD_ORIGENS = [
  "manual",
  "site",
  "indicacao",
  "redes_sociais",
  "evento",
  "outro",
];

export function useLeads() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ["crm-leads"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_leads")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Lead[];
    },
    enabled: !!user,
  });

  const createLead = useMutation({
    mutationFn: async (input: LeadInsert) => {
      const { error } = await supabase.from("crm_leads").insert({
        ...input,
        created_by: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-leads"] });
      toast.success("Lead cadastrado com sucesso");
    },
    onError: () => toast.error("Erro ao cadastrar lead"),
  });

  const updateLead = useMutation({
    mutationFn: async ({ id, ...input }: Partial<LeadInsert> & { id: string }) => {
      const { error } = await supabase.from("crm_leads").update(input).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-leads"] });
      toast.success("Lead atualizado");
    },
    onError: () => toast.error("Erro ao atualizar lead"),
  });

  const deleteLead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("crm_leads").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-leads"] });
      toast.success("Lead removido");
    },
    onError: () => toast.error("Erro ao remover lead"),
  });

  return { leads, isLoading, createLead, updateLead, deleteLead };
}

export function useLeadInteracoes(leadId?: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: interacoes = [], isLoading } = useQuery({
    queryKey: ["crm-lead-interacoes", leadId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("crm_lead_interacoes")
        .select("*")
        .eq("lead_id", leadId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as LeadInteracao[];
    },
    enabled: !!user && !!leadId,
  });

  const createInteracao = useMutation({
    mutationFn: async (input: { lead_id: string; tipo: string; descricao: string }) => {
      const { error } = await supabase.from("crm_lead_interacoes").insert({
        ...input,
        responsavel_id: user!.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-lead-interacoes", leadId] });
      toast.success("Interação registrada");
    },
    onError: () => toast.error("Erro ao registrar interação"),
  });

  return { interacoes, isLoading, createInteracao };
}
