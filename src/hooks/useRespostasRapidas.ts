import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { EtapaResposta, RespostaRapida } from "@/lib/whatsapp/respostasRapidas";

export type SetorWa = "comercial" | "atendimento";

export const BUCKET_RESPOSTAS = "wa-respostas";

/** Biblioteca de respostas rápidas (etapas + respostas) do setor. */
export function useRespostasRapidas(setor: SetorWa) {
  const qc = useQueryClient();
  const chave = ["wa-respostas-rapidas", setor];
  const query = useQuery({
    queryKey: chave,
    refetchOnMount: "always",
    staleTime: 60_000,
    queryFn: async () => {
      const { fetchAllPaginated } = await import("@/lib/supabase-paginate");
      const [etapas, respostas] = await Promise.all([
        (supabase.from("wa_respostas_etapas" as any) as any).select("*").eq("setor", setor).order("ordem"),
        fetchAllPaginated((from, to) =>
          (supabase.from("wa_respostas_rapidas" as any) as any)
            .select("*").eq("setor", setor).order("ordem").order("id").range(from, to)),
      ]);
      if (etapas.error) throw etapas.error;
      return {
        etapas: (etapas.data || []) as EtapaResposta[],
        respostas: (respostas || []) as RespostaRapida[],
      };
    },
  });
  return {
    ...query,
    etapas: query.data?.etapas ?? [],
    respostas: query.data?.respostas ?? [],
    recarregar: () => qc.invalidateQueries({ queryKey: chave }),
  };
}

/** Baixa o arquivo da resposta (bucket privado) como data URL base64, pronto para o envio. */
export async function arquivoComoBase64(path: string): Promise<{ base64: string; blob: Blob }> {
  const { data, error } = await supabase.storage.from(BUCKET_RESPOSTAS).download(path);
  if (error || !data) throw new Error(error?.message || "Arquivo da resposta não encontrado");
  const base64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(data);
  });
  return { base64, blob: data };
}

/** URL temporária para ouvir/ver o arquivo na tela. */
export async function urlTemporaria(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET_RESPOSTAS).createSignedUrl(path, 60 * 30);
  return data?.signedUrl ?? null;
}
