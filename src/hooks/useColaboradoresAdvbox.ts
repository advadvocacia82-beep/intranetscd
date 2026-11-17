import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface ColaboradorAdvbox {
  id: string;
  advbox_user_id: number | null;
  nome: string | null;
  email: string | null;
  setor: string | null;
  cargo: string | null;
  whatsapp: string | null;
  ativo: boolean;
  advbox_ativo: boolean;
  intranet_user_id: string | null;
  intranet_ativo: boolean;
  vinculo_origem: string | null;
  advbox_vinculo_origem: string | null;
  vinculo_confirmado: boolean | null;
  cpf: string | null;
  whatsapp_origem: string | null;
  last_sync_at: string | null;
  receber_alertas: boolean;
  created_at: string;
  updated_at: string;
}

/** Colaborador válido = ativo, ativo no ADVBox e ativo (aprovado) na Intranet. */
export function isColaboradorValido(c: ColaboradorAdvbox) {
  return Boolean(c.ativo && c.advbox_ativo && c.intranet_ativo);
}

/** Normaliza telefone brasileiro para 55 + DDD + número. */
export function normalizarTelefoneBR(raw: string | null | undefined): string | null {
  let d = (raw || "").replace(/\D/g, "");
  if (!d) return null;
  d = d.replace(/^0+/, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 10) {
    const ddd = d.slice(0, 2);
    const rest = d.slice(2);
    if (/^[6-9]/.test(rest)) d = `${ddd}9${rest}`;
  }
  if (d.length !== 10 && d.length !== 11) return null;
  return `55${d}`;
}

export function useColaboradoresAdvbox() {
  return useQuery({
    queryKey: ["colaboradores-advbox"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("colaboradores_advbox")
        .select("*")
        .order("nome");
      if (error) throw error;
      const full = (data || []) as unknown as ColaboradorAdvbox[];
      // Usuários sem perfil de acesso só leem o próprio registro: completa a lista
      // com nomes/vínculos (sem telefone, e-mail ou CPF) para todos os menus jurídicos.
      if (full.length > 1) return full;
      const { data: basico, error: e2 } = await supabase.rpc("colaboradores_advbox_basico");
      if (e2 || !basico || basico.length <= full.length) return full;
      const proprio = new Map(full.map((c) => [c.id, c]));
      return (basico as any[]).map((b) => proprio.get(b.id) ?? ({
        email: null, whatsapp: null, cpf: null, advbox_vinculo_origem: null, vinculo_origem: null,
        whatsapp_origem: null, last_sync_at: null, receber_alertas: false, created_at: "", updated_at: "", ...b,
      } as ColaboradorAdvbox));
    },
  });
}

export function useUpdateColaborador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<ColaboradorAdvbox> & { id: string }) => {
      const patch: Record<string, unknown> = { ...updates };
      if (typeof patch.whatsapp === "string") {
        patch.whatsapp = normalizarTelefoneBR(patch.whatsapp as string) ?? (patch.whatsapp || null);
        patch.whatsapp_origem = "manual";
      }
      const { error } = await supabase
        .from("colaboradores_advbox")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["colaboradores-advbox"] });
      toast.success("Colaborador atualizado");
    },
    onError: (e) => toast.error(e.message),
  });
}

type SyncResumo = {
  advbox_users: number;
  criados: number;
  atualizados: number;
  desativados: number;
  visiveis: number;
  vinculo: { por_email: number; por_nome: number; sem_vinculo: number };
  telefones: { intranet: number; advbox: number; invalidos: number; ausentes: number };
};

/** Sincroniza colaboradores (ADVBox + Intranet + telefones) via Edge Function. */
export function useSyncColaboradoresAdvbox() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("tarefas-colaboradores-sync");
      if (error) {
        const ctx = (error as unknown as { context?: { text?: () => Promise<string> } })?.context;
        const body = await ctx?.text?.().catch(() => null);
        throw new Error(`${error.message}${body ? ` — ${body}` : ""}`);
      }
      const d = data as SyncResumo & { error?: string };
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ["colaboradores-advbox"] });
      const parts = [
        `${d.visiveis} ativo(s) nos dois sistemas`,
        `${d.telefones.intranet + d.telefones.advbox} telefone(s)`,
      ];
      if (d.desativados > 0) parts.push(`${d.desativados} desativado(s)`);
      if (d.vinculo.sem_vinculo > 0) parts.push(`${d.vinculo.sem_vinculo} sem vínculo Intranet`);
      toast.success(`Sincronização: ${parts.join(" · ")}`);
    },
    onError: (e) => toast.error(e.message),
  });
}
