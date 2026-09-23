// Extração e divisão de áudio no próprio computador do usuário.
// Usa ffmpeg.wasm em Web Worker, lendo o arquivo por fatias (WORKERFS) para que
// vídeos de até 4 horas / 2 GB nunca sejam carregados inteiros na memória.
import { FFmpeg } from "@ffmpeg/ffmpeg";
import coreURL from "@ffmpeg/core?url";
import wasmURL from "@ffmpeg/core/wasm?url";
import classWorkerURL from "@ffmpeg/ffmpeg/worker?url";

/** Duração de cada parte e sobreposição entre partes (segundos). */
export const SEGMENTO_SEGUNDOS = 20 * 60; // 20 minutos
export const OVERLAP_SEGUNDOS = 5;

export interface SegmentoAudio {
  indice: number;
  blob: Blob;
  inicioSegundos: number;
  fimSegundos: number;
  overlapSegundos: number;
}

let ffmpegRef: FFmpeg | null = null;

async function carregarFfmpeg(onLog?: (m: string) => void): Promise<FFmpeg> {
  if (ffmpegRef) return ffmpegRef;
  const ff = new FFmpeg();
  if (onLog) ff.on("log", ({ message }) => onLog(message));
  // Se o conversor não iniciar em 60s, desistimos para o sistema poder usar o
  // caminho alternativo em vez de ficar parado em "Preparando o áudio".
  await Promise.race([
    ff.load({ coreURL, wasmURL, classWorkerURL }),
    new Promise((_, rejeitar) =>
      setTimeout(() => rejeitar(new Error("conversor de áudio não iniciou")), 60000)
    ),
  ]);
  ffmpegRef = ff;
  return ff;
}

export async function ffmpegDisponivel(): Promise<boolean> {
  try {
    await carregarFfmpeg();
    return true;
  } catch {
    return false;
  }
}

/** Calcula os intervalos das partes (com sobreposição) para uma duração total. */
export function planejarSegmentos(
  duracaoSegundos: number,
  segmento = SEGMENTO_SEGUNDOS,
  overlap = OVERLAP_SEGUNDOS
) {
  const total = Math.max(1, Math.ceil(duracaoSegundos / segmento));
  const planos: { indice: number; inicio: number; duracao: number; overlap: number }[] = [];
  for (let i = 0; i < total; i++) {
    const inicioBruto = i * segmento;
    const inicio = i === 0 ? 0 : Math.max(0, inicioBruto - overlap);
    const fim = Math.min(duracaoSegundos, inicioBruto + segmento);
    planos.push({
      indice: i,
      inicio,
      duracao: Math.max(1, fim - inicio),
      overlap: i === 0 ? 0 : overlap,
    });
  }
  return planos;
}

function nomeSeguro(nome: string) {
  const ext = (nome.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  return `entrada.${ext || "bin"}`;
}

/**
 * Converte o arquivo em partes de áudio MP3 mono 16 kHz (poucos MB cada),
 * entregando cada parte assim que fica pronta.
 */
export async function extrairSegmentos(
  file: File,
  duracaoSegundos: number,
  onSegmento: (s: SegmentoAudio) => Promise<void> | void,
  opts: {
    segmento?: number;
    overlap?: number;
    onProgresso?: (pct: number) => void;
    cancelado?: () => boolean;
  } = {}
): Promise<number> {
  const ff = await carregarFfmpeg();
  const planos = planejarSegmentos(
    duracaoSegundos,
    opts.segmento ?? SEGMENTO_SEGUNDOS,
    opts.overlap ?? OVERLAP_SEGUNDOS
  );

  const entrada = nomeSeguro(file.name);
  const montado = new File([file], entrada, { type: file.type || "application/octet-stream" });
  const dir = "/entrada";
  try {
    await ff.createDir(dir);
  } catch {
    /* já existe */
  }
  // WORKERFS lê o arquivo por fatias, direto do disco do usuário.
  await ff.mount("WORKERFS" as never, { files: [montado] }, dir);

  try {
    for (const p of planos) {
      if (opts.cancelado?.()) break;
      const saida = `parte-${String(p.indice).padStart(3, "0")}.mp3`;
      const codigo = await ff.exec([
        "-ss",
        String(p.inicio),
        "-t",
        String(p.duracao),
        "-i",
        `${dir}/${entrada}`,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "32k",
        "-y",
        saida,
      ]);
      if (codigo !== 0) throw new Error(`Falha ao preparar a parte ${p.indice + 1} do áudio`);
      const dados = (await ff.readFile(saida)) as Uint8Array;
      await ff.deleteFile(saida).catch(() => undefined);
      if (!dados?.length) throw new Error(`A parte ${p.indice + 1} do áudio saiu vazia`);
      await onSegmento({
        indice: p.indice,
        blob: new Blob([dados.slice().buffer as ArrayBuffer], { type: "audio/mpeg" }),
        inicioSegundos: p.inicio,
        fimSegundos: p.inicio + p.duracao,
        overlapSegundos: p.overlap,
      });
      opts.onProgresso?.(Math.round(((p.indice + 1) / planos.length) * 100));
    }
  } finally {
    await ff.unmount(dir).catch(() => undefined);
  }

  return planos.length;
}
