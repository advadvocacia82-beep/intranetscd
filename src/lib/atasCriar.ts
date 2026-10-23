// Cria uma ata em "Atas de Reunião" a partir de uma transcrição (Tactiq, arquivo ou Transcrever Vídeos),
// usando a mesma geração por IA da tela de atas. Evita duplicar pela chave de origem.
import { supabase } from "@/integrations/supabase/client";

export interface NovaAtaOrigem {
  texto: string;
  titulo: string;
  dataReuniao?: string | null; // yyyy-mm-dd
  origem: "tactiq" | "transcricao";
  tactiqMeetingId?: string | null;
  transcricaoJobId?: string | null;
  clienteAdvboxId?: number | null;
  clienteNome?: string | null;
  processo?: string | null;
  duracaoSegundos?: number | null;
  userId?: string | null;
}

export async function hashTexto(texto: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto.trim()));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export async function ataJaExiste(o: { tactiqMeetingId?: string | null; transcricaoJobId?: string | null }) {
  let q = supabase.from("atas_reuniao").select("id").limit(1);
  if (o.tactiqMeetingId) q = q.eq("tactiq_meeting_id", o.tactiqMeetingId);
  else if (o.transcricaoJobId) q = q.eq("transcricao_job_id", o.transcricaoJobId);
  else return null;
  const { data } = await q;
  return data?.[0]?.id ?? null;
}

export async function criarAtaDeTranscricao(o: NovaAtaOrigem): Promise<string> {
  if (o.texto.trim().length < 40) throw new Error("Transcrição muito curta para gerar a ata");
  const existente = await ataJaExiste(o);
  if (existente) throw new Error("Já existe uma ata gerada a partir desta reunião.");
  const dataReuniao = o.dataReuniao || new Date().toISOString().slice(0, 10);
  const { data: gen, error } = await supabase.functions.invoke("generate-meeting-minutes", {
    body: { transcricao: o.texto, titulo: o.titulo, data_reuniao: dataReuniao },
  });
  if (error) throw error;
  if ((gen as any)?.error) throw new Error((gen as any).error);
  const { data, error: insErr } = await supabase.from("atas_reuniao").insert({
    titulo: o.titulo || "Ata de reunião",
    data_reuniao: dataReuniao,
    participantes: ((gen as any).participantes ?? []) as any,
    conteudo_markdown: (gen as any).markdown ?? "",
    transcricao_original: o.texto,
    origem: o.origem,
    tactiq_meeting_id: o.tactiqMeetingId ?? null,
    transcricao_job_id: o.transcricaoJobId ?? null,
    cliente_advbox_id: o.clienteAdvboxId ?? null,
    cliente_nome: o.clienteNome ?? null,
    processo: o.processo ?? null,
    duracao_segundos: o.duracaoSegundos ?? null,
    created_by: o.userId ?? null,
  } as any).select("id").single();
  if (insErr) throw insErr;
  return (data as any).id as string;
}
