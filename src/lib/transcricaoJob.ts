// Orquestração do lado do navegador para o módulo "Transcrever".
// Fluxo: um único arquivo -> áudio extraído e dividido em partes de ~20 min com
// sobreposição (ffmpeg no navegador, lendo o arquivo em fatias) -> cada parte sobe
// de forma retomável para o armazenamento privado -> o servidor transcreve as
// partes em segundo plano, em paralelo, e entrega o texto parte por parte.
import { supabase } from "@/integrations/supabase/client";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { decodeToMono16k, splitIntoChunks, TARGET_RATE, getMediaDuration } from "@/lib/mediaAudio";
import {
  extrairSegmentos,
  SEGMENTO_SEGUNDOS,
  OVERLAP_SEGUNDOS,
  planejarSegmentos,
} from "@/lib/transcricao/ffmpegAudio";
import {
  enviarRetomavel,
  confirmarNoStorage,
  BUCKET_TRANSCRICAO,
  formatarVelocidade,
  type ProgressoEnvio,
} from "@/lib/transcricao/uploadResumavel";

export { BUCKET_TRANSCRICAO, formatarVelocidade };

const MAX_PARTE_BYTES = 1.8 * 1024 * 1024 * 1024;

export type ParteJob = {
  index: number;
  path: string;
  startSeconds: number;
  texto?: string | null;
  arquivo?: string;
  arquivoOrdem?: number;
};

export type PartePersistida = {
  id: string;
  indice: number;
  status: string;
  tentativas: number;
  erro: string | null;
  texto: string | null;
  inicio_segundos: number;
  fim_segundos: number | null;
  overlap_segundos: number;
  segmentos?: { inicio: number; fim: number; texto: string }[] | null;
  tamanho_bytes?: number | null;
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
  pausado?: boolean | null;
  fase?: string | null;
  arquivo_nome?: string;
  arquivo_path?: string | null;
  processador?: string | null;
  transcricao_literal?: string | null;
  transcricao_revisada?: string | null;
  created_at?: string;
};

export interface IniciarOpts {
  instrucoes?: string;
  timestamps?: string;
  duracao?: number;
  duracoes?: number[];
  onEtapa?: (msg: string, progresso: number) => void;
  onEnvio?: (p: ProgressoEnvio & { parte: number; total: number }) => void;
  onJobCriado?: (jobId: string) => void;
}

/** Duração exata de um WAV 16 bits mono gerado aqui. */
function duracaoWav(blob: Blob, sampleRate = TARGET_RATE) {
  return Math.max(0, (blob.size - 44) / 2 / sampleRate);
}

const NOTA_CONTINUIDADE =
  "Este material é UMA única gravação contínua, entregue em partes sequenciais com pequena " +
  "sobreposição. Trate tudo como um só evento: mantenha os mesmos nomes/identificações de " +
  "participantes do início ao fim, preserve a ordem e a continuidade dos horários e não repita " +
  "trechos que apareçam no fim de uma parte e no começo da seguinte.";

async function atualizarJob(jobId: string, patch: Record<string, unknown>) {
  await supabase.from("transcricao_jobs").update(patch as never).eq("id", jobId);
}

async function registrarParte(
  jobId: string,
  userId: string,
  p: {
    indice: number;
    path: string;
    inicio: number;
    fim: number | null;
    overlap: number;
  }
) {
  await supabase.from("transcricao_partes").upsert(
    {
      job_id: jobId,
      user_id: userId,
      indice: p.indice,
      path: p.path,
      inicio_segundos: p.inicio,
      fim_segundos: p.fim,
      overlap_segundos: p.overlap,
      status: "aguardando",
      tentativas: 0,
      erro: null,
      texto: null,
    } as never,
    { onConflict: "job_id,indice" }
  );
}

/** O servidor de mídia (FFmpeg) está ligado? Sinal nos últimos 2 minutos. */
export async function servidorMidiaOnline(): Promise<boolean> {
  const limite = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("transcricao_media_workers")
    .select("worker_id")
    .gt("ultimo_sinal", limite)
    .limit(1);
  return Boolean(data?.length);
}

/**
 * Caminho principal: envia o arquivo original inteiro (retomável) e o servidor
 * de mídia corta, extrai o áudio e alimenta a fila. O navegador pode ser fechado
 * assim que o envio termina.
 */
async function iniciarNoServidor(file: File, opts: IniciarOpts): Promise<string> {
  const etapa = opts.onEtapa ?? (() => {});
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) throw new Error("Sessão expirada. Entre novamente para transcrever.");
  if (!file.size) throw new Error("O arquivo selecionado está vazio.");

  const duracao = opts.duracao || (await getMediaDuration(file)) || 0;
  const instrucoes = [opts.instrucoes?.trim(), NOTA_CONTINUIDADE].filter(Boolean).join("\n\n");
  const { data: job, error } = await supabase
    .from("transcricao_jobs")
    .insert({
      user_id: userId,
      arquivo_nome: file.name,
      arquivo_tamanho: file.size,
      duracao_segundos: duracao || null,
      mime: file.type || null,
      instrucoes: instrucoes || null,
      timestamps_modo: opts.timestamps || "nenhum",
      status: "enviando",
      progresso: 1,
      fase: "enviando",
      processador: "servidor",
      overlap_segundos: 3,
      etapa_msg: "Enviando arquivo",
    } as never)
    .select("id")
    .single();
  if (error || !job) throw new Error(error?.message ?? "Não foi possível iniciar a transcrição.");
  const jobId = (job as { id: string }).id;
  opts.onJobCriado?.(jobId);

  // Caminho com UUID; o nome original fica só no banco.
  const ext = ((file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin").slice(0, 8);
  const path = `${userId}/${jobId}/original/${crypto.randomUUID()}.${ext}`;
  try {
    let ultimo = 0;
    await enviarRetomavel(file, path, {
      contentType: file.type || "application/octet-stream",
      onProgresso: (p) => {
        opts.onEnvio?.({ ...p, parte: 1, total: 1 });
        etapa(`Enviando arquivo (${p.pct}%)`, Math.round(p.pct * 0.05));
        if (Date.now() - ultimo > 5000) {
          ultimo = Date.now();
          void atualizarJob(jobId, { upload_bytes: p.enviados, progresso: Math.round(p.pct * 0.05) });
        }
      },
    });
    const salvo = await confirmarNoStorage(path);
    if (salvo !== file.size) {
      throw new Error(`Arquivo salvo incompleto (${salvo} de ${file.size} bytes). Envie novamente.`);
    }
    await atualizarJob(jobId, {
      arquivo_path: path,
      upload_bytes: salvo,
      fase: "aguardando_corte",
      status: "extraindo_audio",
      progresso: 5,
      etapa_msg: "Arquivo recebido — aguardando a preparação do vídeo",
    });
    etapa("Arquivo recebido — preparando o vídeo no servidor", 5);
    return jobId;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await atualizarJob(jobId, { status: "erro", erro: `Envio do arquivo falhou: ${msg}`, fase: "pronto" });
    throw e;
  }
}

/**
 * Cria o trabalho, prepara/envia o áudio em partes e dispara o processamento no
 * servidor. Aceita um arquivo único (recomendado) ou vários arquivos do mesmo
 * evento, na ordem. Devolve o id do trabalho.
 */
export async function iniciarTranscricao(
  entrada: File | File[],
  opts: IniciarOpts = {}
): Promise<string> {
  const arquivos = Array.isArray(entrada) ? entrada.filter(Boolean) : [entrada];
  if (!arquivos.length) throw new Error("Selecione um vídeo ou áudio.");

  // Versão oficial: somente pelo servidor de mídia.
  if (!(await servidorMidiaOnline().catch(() => false))) {
    throw new Error("Servidor de mídia indisponível. Tente novamente em alguns minutos.");
  }
  if (arquivos.length === 1) return iniciarNoServidor(arquivos[0], opts);
  throw new Error("Envie um único arquivo por vez.");
  // eslint-disable-next-line no-unreachable

  const etapa = opts.onEtapa ?? (() => {});
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) throw new Error("Sessão expirada. Entre novamente para transcrever.");

  const multi = arquivos.length > 1;
  const nome = multi ? `${arquivos[0].name} (+${arquivos.length - 1})` : arquivos[0].name;
  const tamanhoTotal = arquivos.reduce((s, f) => s + f.size, 0);
  const instrucoes = [opts.instrucoes?.trim(), NOTA_CONTINUIDADE].filter(Boolean).join("\n\n");

  const duracoes: number[] = [];
  for (let i = 0; i < arquivos.length; i++) {
    duracoes.push(opts.duracoes?.[i] || (await getMediaDuration(arquivos[i])) || 0);
  }
  const duracaoTotal = opts.duracao || duracoes.reduce((s, d) => s + d, 0);

  etapa("Preparando o envio", 2);
  const { data: job, error: jobErr } = await supabase
    .from("transcricao_jobs")
    .insert({
      user_id: userId,
      arquivo_nome: nome,
      arquivo_tamanho: tamanhoTotal,
      duracao_segundos: duracaoTotal || null,
      mime: arquivos[0].type || null,
      instrucoes: instrucoes || null,
      timestamps_modo: opts.timestamps || "nenhum",
      status: "extraindo_audio",
      progresso: 2,
      fase: "preparando",
      overlap_segundos: OVERLAP_SEGUNDOS,
      etapa_msg: "Preparando o áudio do arquivo",
    } as never)
    .select("id")
    .single();
  if (jobErr || !job) throw new Error(jobErr?.message ?? "Não foi possível iniciar a transcrição.");
  const jobId = (job as { id: string }).id;
  opts.onJobCriado?.(jobId);

  try {
    const partes: ParteJob[] = [];
    let offset = 0;
    let indiceGlobal = 0;
    let origem = "audio_extraido";
    let jaDisparou = false;

    const previsaoTotal = arquivos.reduce(
      (s, _f, i) => s + planejarSegmentos(duracoes[i] || SEGMENTO_SEGUNDOS).length,
      0
    );

    const subirParte = async (
      blob: Blob,
      info: { inicio: number; fim: number | null; overlap: number; ext: string; arquivo: string; ordem: number }
    ) => {
      const path = `${userId}/${jobId}/parte-${String(indiceGlobal).padStart(3, "0")}.${info.ext}`;
      await enviarRetomavel(blob, path, {
        contentType: blob.type || "audio/mpeg",
        onProgresso: (p) =>
          opts.onEnvio?.({ ...p, parte: indiceGlobal + 1, total: previsaoTotal || 1 }),
      });
      await registrarParte(jobId, userId, {
        indice: indiceGlobal,
        path,
        inicio: info.inicio,
        fim: info.fim,
        overlap: info.overlap,
      });
      partes.push({
        index: indiceGlobal,
        path,
        startSeconds: info.inicio,
        texto: null,
        arquivo: info.arquivo,
        arquivoOrdem: info.ordem,
      });
      indiceGlobal++;
      await atualizarJob(jobId, {
        partes: partes as unknown as never,
        total_partes: partes.length,
        status: "transcrevendo",
        origem,
        progresso: Math.min(
          40,
          4 + Math.round((partes.length / Math.max(1, previsaoTotal)) * 30)
        ),
        etapa_msg:
          previsaoTotal > 1
            ? `Dividindo em partes (${partes.length} de ${previsaoTotal} prontas)`
            : "Enviando o áudio com segurança",
      });
      // Assim que a primeira parte sobe, o servidor já começa a transcrever.
      if (!jaDisparou) {
        jaDisparou = true;
        void dispararProcessamento(jobId);
      }
    };

    for (let a = 0; a < arquivos.length; a++) {
      const file = arquivos[a];
      const rotulo = multi ? `parte ${a + 1} de ${arquivos.length}` : "arquivo";
      const dur = duracoes[a] || 0;
      let preparado = false;

      // 1) Caminho principal: ffmpeg no navegador, em fatias, com sobreposição.
      if (dur > 0) {
        try {
          etapa(`Preparando o áudio do ${rotulo}`, 4);
          await extrairSegmentos(
            file,
            dur,
            async (seg) => {
              await subirParte(seg.blob, {
                inicio: offset + seg.inicioSegundos,
                fim: offset + seg.fimSegundos,
                overlap: seg.overlapSegundos,
                ext: "mp3",
                arquivo: file.name,
                ordem: a + 1,
              });
            },
            {
              onProgresso: (pct) =>
                etapa(`Preparando o áudio (${pct}%)`, 4 + Math.round((pct / 100) * 20)),
            }
          );
          preparado = true;
        } catch (e) {
          console.warn("[transcricao] ffmpeg indisponível, usando o caminho alternativo", e);
        }
      }

      // 2) Reserva: decodificação nativa do navegador (arquivos curtos/incomuns).
      if (!preparado) {
        try {
          const samples = await decodeToMono16k(file, (p) =>
            etapa(`Preparando o áudio do ${rotulo} (${Math.round(p)}%)`, 4 + Math.round(p / 6))
          );
          const brutos = splitIntoChunks(samples, TARGET_RATE);
          for (const b of brutos) {
            await subirParte(b.blob, {
              inicio: offset + b.startSeconds,
              fim: offset + b.startSeconds + duracaoWav(b.blob),
              overlap: 0,
              ext: "wav",
              arquivo: file.name,
              ordem: a + 1,
            });
          }
          preparado = true;
        } catch (e) {
          // 3) Último recurso: envia o arquivo original (o servidor extrai o áudio na IA).
          if (file.size > MAX_PARTE_BYTES) {
            throw new Error(
              `Não foi possível preparar o áudio do ${rotulo} neste navegador. Converta para MP3/M4A e envie novamente.`
            );
          }
          origem = "arquivo_original";
          console.warn("[transcricao] enviando arquivo original", e);
          await subirParte(file, {
            inicio: offset,
            fim: dur ? offset + dur : null,
            overlap: 0,
            ext: (file.name.split(".").pop() || "mp4").toLowerCase(),
            arquivo: file.name,
            ordem: a + 1,
          });
        }
      }

      offset += dur;
    }

    if (!partes.length) throw new Error("Nenhum áudio foi encontrado no arquivo enviado.");

    await atualizarJob(jobId, {
      fase: "pronto",
      total_partes: partes.length,
      status: "transcrevendo",
      etapa_msg: `Transcrevendo parte 1 de ${partes.length}`,
    });
    void dispararProcessamento(jobId);
    return jobId;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await atualizarJob(jobId, { status: "erro", erro: msg, etapa_msg: null, fase: "pronto" });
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
  const { data: j } = await supabase
    .from("transcricao_jobs")
    .select("processador, arquivo_path, fase, total_partes")
    .eq("id", jobId)
    .maybeSingle();
  const job = j as { processador?: string; arquivo_path?: string | null; fase?: string; total_partes?: number } | null;
  if (job?.processador === "servidor" && !job.arquivo_path) {
    // O arquivo nunca chegou ao servidor: não há o que retomar.
    await atualizarJob(jobId, {
      status: "erro",
      fase: "pronto",
      erro: "O envio do arquivo não terminou (a página foi fechada ou a internet caiu antes de 100%). Envie o arquivo novamente.",
      etapa_msg: null,
    });
    return;
  }
  if (job?.processador === "servidor" && job.arquivo_path) {
    const { count } = await supabase
      .from("transcricao_partes")
      .select("id", { count: "exact", head: true })
      .eq("job_id", jobId);
    // Corte não terminou (ou faltam partes): o servidor refaz só o que falta.
    if (job.fase !== "pronto" || (count ?? 0) < (job.total_partes ?? 0) || !count) {
      await atualizarJob(jobId, {
        fase: "aguardando_corte",
        corte_lease_ate: null,
        corte_tentativas: 0,
        status: "extraindo_audio",
        erro: null,
        cancelado: false,
        pausado: false,
        etapa_msg: "Retomando a preparação do vídeo",
      });
    }
  }
  await supabase
    .from("transcricao_partes")
    .update({ status: "aguardando", erro: null, tentativas: 0 } as never)
    .eq("job_id", jobId)
    .in("status", ["erro", "transcrevendo"]);
  await atualizarJob(jobId, {
    status: "transcrevendo",
    erro: null,
    cancelado: false,
    pausado: false,
    etapa_msg: "Retomando a transcrição",
  });
  await dispararProcessamento(jobId);
}

/** Reprocessa apenas uma parte que falhou. */
export async function reprocessarParte(jobId: string, indice: number) {
  await supabase
    .from("transcricao_partes")
    .update({ status: "aguardando", erro: null, tentativas: 0 } as never)
    .eq("job_id", jobId)
    .eq("indice", indice);
  await atualizarJob(jobId, { status: "transcrevendo", erro: null, pausado: false });
  await dispararProcessamento(jobId);
}

export async function pausarTranscricao(jobId: string) {
  await atualizarJob(jobId, { pausado: true, etapa_msg: "Pausado pelo usuário" });
}

export async function continuarTranscricao(jobId: string) {
  await atualizarJob(jobId, { pausado: false, etapa_msg: "Retomando a transcrição" });
  await dispararProcessamento(jobId);
}

export async function cancelarTranscricao(jobId: string) {
  await atualizarJob(jobId, { cancelado: true, etapa_msg: "Cancelando..." });
}

/** Partes persistidas de um trabalho, em ordem. */
export async function carregarPartes(jobId: string): Promise<PartePersistida[]> {
  const { data } = await supabase
    .from("transcricao_partes")
    .select("id, indice, status, tentativas, erro, texto, inicio_segundos, fim_segundos, overlap_segundos, segmentos, tamanho_bytes")
    .eq("job_id", jobId)
    .order("indice", { ascending: true });
  return (data ?? []) as unknown as PartePersistida[];
}
