// Transcrição de áudio/vídeo no cliente: extrai PCM 16 kHz, divide em partes
// e envia cada parte para a edge function `transcrever-midia` (mesma usada
// pelo módulo "Transcrever Vídeos").
import { supabase } from "@/integrations/supabase/client";
import { decodeToMono16k, splitIntoChunks, joinTranscripts } from "@/lib/mediaAudio";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface TranscreverOpts {
  onFase?: (fase: string) => void;
  onProgresso?: (pct: number) => void;
}

export async function transcreverArquivo(file: File, opts: TranscreverOpts = {}): Promise<string> {
  opts.onFase?.("Extraindo áudio...");
  const samples = await decodeToMono16k(file, (p) => opts.onProgresso?.(Math.min(20, p / 5)));
  const chunks = splitIntoChunks(samples);
  const partes: string[] = [];

  for (let i = 0; i < chunks.length; i++) {
    opts.onFase?.(`Transcrevendo parte ${i + 1} de ${chunks.length}...`);
    const esperas = [4000, 10000, 20000];
    let data: any = null;
    for (let tentativa = 0; ; tentativa++) {
      const fd = new FormData();
      fd.append("audio", chunks[i].blob, `parte-${i}.wav`);
      const res = await supabase.functions.invoke("transcrever-midia", { body: fd });
      let msg = "";
      if (res.error) {
        msg = await getEdgeFunctionErrorMessage(res.error, "Falha ao transcrever o áudio");
      } else if ((res.data as any)?.error) {
        msg = (res.data as any).error;
      } else {
        data = res.data;
        break;
      }
      if (/limite|429|rate|ocupado/i.test(msg) && tentativa < esperas.length) {
        opts.onFase?.(`Serviço ocupado — nova tentativa em ${esperas[tentativa] / 1000}s...`);
        await sleep(esperas[tentativa]);
        continue;
      }
      throw new Error(msg);
    }
    partes.push(String(data?.text ?? "").trim());
    opts.onProgresso?.(20 + Math.round(((i + 1) / chunks.length) * 80));
  }

  return joinTranscripts(partes);
}

/** Limpa marcações de tempo de .vtt / .srt / .sbv */
export function limparLegenda(texto: string) {
  return texto
    .replace(/^WEBVTT.*$/gim, "")
    .replace(/^\d+$/gm, "")
    .replace(/^\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}\s*(-->|,)\s*\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}.*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
