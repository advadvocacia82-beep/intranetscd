import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  DEFAULT_SIGNATURE,
  buildSignatureLine,
  type SignatureSettings,
} from "@/lib/whatsapp-signature";

/** Configuração da identificação do colaborador por setor. */
export function useSignatureSettings(sector: "atendimento" | "comercial") {
  return useQuery({
    queryKey: ["whatsapp_signature_settings", sector],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<SignatureSettings> => {
      const { data } = await supabase
        .from("whatsapp_signature_settings" as any)
        .select("enabled, template, use_full_name, include_cargo, ai_template")
        .eq("sector", sector)
        .maybeSingle();
      return { ...DEFAULT_SIGNATURE, ...((data as any) || {}) };
    },
  });
}

/** Assinatura do colaborador logado, exatamente como o cliente receberá. */
export function useMySignature(sector: "atendimento" | "comercial") {
  const { user } = useAuth();
  const { data: settings = DEFAULT_SIGNATURE } = useSignatureSettings(sector);

  const profile = useQuery({
    queryKey: ["whatsapp_signature_profile", user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, cargo")
        .eq("user_id", user!.id)
        .maybeSingle();
      return data || null;
    },
  });

  return {
    settings,
    profile: profile.data,
    signature: buildSignatureLine(settings, profile.data || {}),
  };
}
