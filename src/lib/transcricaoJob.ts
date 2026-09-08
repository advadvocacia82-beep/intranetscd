// Orquestração do lado do navegador para o módulo "Transcrever".
// Fluxo: extrai o áudio num Web Worker -> envia as partes para o bucket privado
// -> cria/atualiza o trabalho -> o processamento acontece no servidor.
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { decodeToMono16k, splitIntoChunks, TARGET_RATE } from "@/lib/mediaAudio";

export const BUCKET_TRANSCRICAO = "transcricoes-temp";
const MAX_PARTE_BYTES = 45 * 1024 * 1024; // margem sobre o limite de 50 MB do bucket

export type ParteJob = {
  index: number;
  path: string;
  startSeconds: number;
  texto?: string | null;
  /** Nome do arquivo de origem — usado quando o vídeo vem dividido em partes. */
  arquivo?: string;
  /** Ordem do arquivo de origem (1, 2, 3...). */
  arquivoOrdem?: number;
};

export type JobRow = {
  id: string;
  status: string;
  progresso: number;
  etapa_msg: string | null;
  transcricao: string | null;
  modelo: string | null;
  erro: string | null;
  total_partes: number;
  parte_atual: number;
  tempos: Record<string, number> | null;
  partes?: ParteJob[] | null;
};

export interface IniciarOpts {
  instrucoes?: string;
  timestamps?: string;
  duracao?: number;
  onEtapa?: (msg: string, progresso: number) => void;
}

/** Duração exata de um WAV 16 bits mono gerado aqui (sem precisar decodificar de novo). */
function duracaoWav(blob: Blob, sampleRate = TARGET_RATE) {
  return Math.max(0, (blob.size - 44) / 2 / sampleRate);
}

/**
 * Nota anexada às instruções quando o vídeo chega dividido em partes, para a
 * organização final manter os mesmos nomes de participantes e a sequência de horários.
 */
const NOTA_MULTIPARTE =
  "Este material é UMA única gravação contínua, enviada em partes sequenciais. " +
  "Trate tudo como um só evento: mantenha os mesmos nomes/identificações de participantes " +
  "do início ao fim, preserve a ordem e a continuidade dos horários e não repita trechos " +
  "que apareçam no fim de uma parte e no começo da seguinte.";

/**
 * Extrai o áudio do arquivo. A decodificação é feita na thread principal
 * (AudioContext/OfflineAudioContext não existem dentro de Web Worker — era exatamente
 * isso que travava a etapa "Extraindo áudio"); a divisão e a geração dos WAV,
 * que são o trabalho pesado em JavaScript, seguem num Worker.
 */
async function extrairAudio(
  file: File,
  onProgresso: (p: number) => void
): Promise<{ blob: Blob; startSeconds: number; index: number }[]> {
  const samples = await decodeToMono16k(file, onProgresso);
  onProgresso(85);

  const viaWorker = await new Promise<
    { blob: Blob; startSeconds: number; index: number }[] | null
  >((resolve) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL("../workers/audioExtract.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      resolve(null);
      return;
    }
    worker.onmessage = (ev: MessageEvent) => {
      const d = ev.data;
      worker.terminate();
      resolve(d?.tipo === "pronto" ? (d.partes ?? []) : null);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(null);
    };
    worker.postMessage({ samples, sampleRate: TARGET_RATE });
  });

  onProgresso(100);
  // Sem Worker disponível, divide na própria thread — mais lento, mas nunca trava o fluxo.
  return viaWorker ?? splitIntoChunks(samples, TARGET_RATE);
}

/**
 * Cria o trabalho, envia o áudio e dispara o processamento no servidor.
 * Devolve o id do trabalho — o acompanhamento é feito em tempo real na tela.
 */
export async function iniciarTranscricao(file: File, opts: IniciarOpts = {}): Promise<string> {
  const etapa = opts.onEtapa ?? (() => {});
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) throw new Error("Sessão expirada. Entre novamente para transcrever.");

  etapa("Preparando o envio", 3);
  const { data: job, error: jobErr } = await supabase
    .from("transcricao_jobs")
    .insert({
      user_id: userId,
      arquivo_nome: file.name,
      arquivo_tamanho: file.size,
      duracao_segundos: opts.duracao || null,
      mime: file.type || null,
      instrucoes: opts.instrucoes || null,
      timestamps_modo: opts.timestamps || "nenhum",
      status: "extraindo_audio",
      progresso: 3,
      etapa_msg: "Extraindo o áudio do arquivo",
    })
    .select("id")
    .single();
  if (jobErr || !job) throw new Error(jobErr?.message ?? "Não foi possível iniciar a transcrição.");
  const jobId = job.id as string;

  const falhar = async (msg: string) => {
    await supabase
      .from("transcricao_jobs")
      .update({ status: "erro", erro: msg, etapa_msg: null })
      .eq("id", jobId);
  };

  try {
    // 1) Só o áudio é extraído — o vídeo nunca vai inteiro para a IA
    etapa("Extraindo o áudio do arquivo (0%)", 4);
    let brutos: { blob: Blob; startSeconds: number; index: number }[] = [];
    let origem = "audio_extraido";
    try {
      brutos = await extrairAudio(file, (p) =>
        etapa(`Extraindo o áudio do arquivo (${Math.min(100, Math.round(p))}%)`, 4 + Math.round(p * 0.08))
      );
    } catch (e) {
      // Navegador não conseguiu decodificar (container incomum): envia o arquivo original
      if (file.size > MAX_PARTE_BYTES) {
        throw new Error(
          "Não foi possível extrair o áudio deste arquivo neste navegador. Converta para MP3/M4A e envie novamente."
        );
      }
      brutos = [{ blob: file, startSeconds: 0, index: 0 }];
      origem = "arquivo_original";
      console.warn("[transcricao] extração no navegador falhou, enviando arquivo original", e);
    }
    if (!brutos.length) throw new Error("Nenhum áudio foi encontrado no arquivo.");

    // 2) Envio direto ao bucket privado (sem base64)
    const ext = origem === "arquivo_original" ? (file.name.split(".").pop() || "mp4") : "wav";
    const partes: ParteJob[] = [];
    await supabase
      .from("transcricao_jobs")
      .update({ status: "enviando", progresso: 12, etapa_msg: "Enviando o áudio com segurança", origem })
      .eq("id", jobId);

    for (let i = 0; i < brutos.length; i++) {
      const b = brutos[i];
      if (b.blob.size > MAX_PARTE_BYTES) {
        throw new Error("Uma das partes do áudio ficou muito grande. Envie um arquivo menor ou já em MP3.");
      }
      const path = `${userId}/${jobId}/parte-${String(i).padStart(3, "0")}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET_TRANSCRICAO)
        .upload(path, b.blob, { contentType: b.blob.type || "audio/wav", upsert: true });
      if (upErr) throw new Error(`Falha ao enviar o áudio: ${upErr.message}`);
      partes.push({ index: i, path, startSeconds: b.startSeconds, texto: null });
      etapa(
        `Enviando o áudio (${i + 1}/${brutos.length})`,
        12 + Math.round(((i + 1) / brutos.length) * 3)
      );
    }

    // 3) Processamento em segundo plano
    await supabase
      .from("transcricao_jobs")
      .update({
        partes: partes as unknown as never,
        total_partes: partes.length,
        status: "transcrevendo",
        progresso: 15,
        etapa_msg: `Transcrevendo parte 1 de ${partes.length}`,
      })
      .eq("id", jobId);

    void dispararProcessamento(jobId);
    return jobId;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await falhar(msg);
    throw e;
  }
}

/** Dispara (ou retoma) o processamento no servidor, sem travar a tela. */
export async function dispararProcessamento(jobId: string) {
  try {
    const res = await supabase.functions.invoke("transcricao-worker", { body: { job_id: jobId } });
    if (res.error) {
      const msg = await getEdgeFunctionErrorMessage(res.error, "Falha ao processar a transcrição");
      console.error("[transcricao] worker", msg);
    }
  } catch (e) {
    console.error("[transcricao] worker", e);
  }
}

/** Tenta novamente sem reenviar o arquivo: as partes já transcritas são mantidas. */
export async function tentarNovamente(jobId: string) {
  await supabase
    .from("transcricao_jobs")
    .update({ status: "transcrevendo", erro: null, cancelado: false, etapa_msg: "Retomando a transcrição" })
    .eq("id", jobId);
  await dispararProcessamento(jobId);
}

export async function cancelarTranscricao(jobId: string) {
  await supabase
    .from("transcricao_jobs")
    .update({ cancelado: true, etapa_msg: "Cancelando..." })
    .eq("id", jobId);
}
