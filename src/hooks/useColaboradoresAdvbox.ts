import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAdvboxUsers } from "@/hooks/useAdvbox";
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
  receber_alertas: boolean;
  created_at: string;
  updated_at: string;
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
      return data as ColaboradorAdvbox[];
    },
  });
}

export function useUpdateColaborador() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<ColaboradorAdvbox> & { id: string }) => {
      const { error } = await supabase
        .from("colaboradores_advbox")
        .update(updates)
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

export function useSyncColaboradoresAdvbox() {
  const qc = useQueryClient();
  const { data: advboxUsers } = useAdvboxUsers();

  return useMutation({
    mutationFn: async () => {
      if (!advboxUsers || advboxUsers.length === 0) {
        throw new Error("Nenhum colaborador encontrado no ADVBOX");
      }

      const idsAtuais: number[] = [];

      for (const user of advboxUsers) {
        const advboxId = user.id || user.user_id;
        if (!advboxId) continue;
        idsAtuais.push(Number(advboxId));

        const { data: existing } = await supabase
          .from("colaboradores_advbox")
          .select("id")
          .eq("advbox_user_id", advboxId)
          .maybeSingle();

        if (existing) {
          await supabase
            .from("colaboradores_advbox")
            .update({ nome: user.name || user.user_name, email: user.email || null, ativo: true })
            .eq("id", existing.id);
        } else {
          await supabase.from("colaboradores_advbox").insert({
            advbox_user_id: advboxId,
            nome: user.name || user.user_name || "",
            email: user.email || null,
          });
        }
      }

      // Desativa quem não existe mais no ADVBox (evita ex-colaborador em Tarefas/relatórios)
      let desativados = 0;
      if (idsAtuais.length > 0) {
        const { data } = await supabase
          .from("colaboradores_advbox")
          .update({ ativo: false })
          .eq("ativo", true)
          .not("advbox_user_id", "in", `(${idsAtuais.join(",")})`)
          .select("id");
        desativados = data?.length ?? 0;
      }

      return { total: advboxUsers.length, desativados };
    },
    onSuccess: ({ total, desativados }) => {
      qc.invalidateQueries({ queryKey: ["colaboradores-advbox"] });
      toast.success(
        desativados > 0
          ? `${total} colaboradores sincronizados · ${desativados} desativado(s)`
          : `${total} colaboradores sincronizados`,
      );
    },
    onError: (e) => toast.error(e.message),
  });
}

