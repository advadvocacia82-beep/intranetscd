// Extração de áudio no navegador (nada é armazenado no servidor).
// Decodifica vídeo/áudio -> PCM mono 16 kHz -> WAV completo, dividido em partes.

export const CHUNK_SECONDS = 8 * 60; // 8 minutos por parte
export const TARGET_RATE = 16000;

export async function getMediaDuration(file: File): Promise<number> {
  return await new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement("video");
    el.preload = "metadata";
    el.muted = true;
    let fim = false;
    const done = (v: number) => {
      if (fim) return;
      fim = true;
      clearTimeout(t);
      el.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(v);
    };
    // Alguns formatos (MOV/HEVC, MKV, OGG do WhatsApp) nunca respondem no navegador:
    // sem duração, o servidor descobre sozinho — a tela não pode ficar travada.
    const t = setTimeout(() => done(0), 8000);
    el.onloadedmetadata = () => done(isFinite(el.duration) ? el.duration : 0);
    el.onerror = () => done(0);
    el.src = url;
  });
}

/** Decodifica o arquivo e devolve o áudio em mono 16 kHz. Só roda na thread principal. */
export async function decodeToMono16k(
  file: File,
  onProgress?: (p: number) => void
): Promise<Float32Array> {
  const Ctx: typeof AudioContext | undefined =
    (globalThis as any).AudioContext || (globalThis as any).webkitAudioContext;
  const OfflineCtx: typeof OfflineAudioContext | undefined =
    (globalThis as any).OfflineAudioContext || (globalThis as any).webkitOfflineAudioContext;
  if (!Ctx || !OfflineCtx) {
    throw new Error("Este navegador não permite extrair o áudio do arquivo.");
  }

  const buf = await file.arrayBuffer();
  onProgress?.(30);
  const ctx = new Ctx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(buf.slice(0));
  } finally {
    ctx.close();
  }
  onProgress?.(55);

  const frames = Math.ceil((decoded.duration * TARGET_RATE) | 0) || 1;
  const offline = new OfflineCtx(1, frames, TARGET_RATE);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  onProgress?.(75);
  return rendered.getChannelData(0).slice(0);
}

export function encodeWav(samples: Float32Array, sampleRate = TARGET_RATE): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let off = 44;
  for (let i = 0; i < samples.length; i++, off += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export type AudioChunk = { blob: Blob; startSeconds: number; index: number };

/** Divide o áudio em partes de ~8 min (cortando em trechos mais silenciosos). */
export function splitIntoChunks(samples: Float32Array, sampleRate = TARGET_RATE): AudioChunk[] {
  const size = CHUNK_SECONDS * sampleRate;
  const chunks: AudioChunk[] = [];
  if (samples.length <= size) {
    return [{ blob: encodeWav(samples, sampleRate), startSeconds: 0, index: 0 }];
  }
  let start = 0;
  let index = 0;
  while (start < samples.length) {
    let end = Math.min(start + size, samples.length);
    if (end < samples.length) end = findQuietCut(samples, end, sampleRate);
    chunks.push({
      blob: encodeWav(samples.subarray(start, end), sampleRate),
      startSeconds: start / sampleRate,
      index: index++,
    });
    start = end;
  }
  return chunks;
}

/** Procura o ponto mais silencioso numa janela de ±5s para evitar cortar no meio de uma fala. */
function findQuietCut(samples: Float32Array, target: number, sampleRate: number): number {
  const window = 5 * sampleRate;
  const from = Math.max(0, target - window);
  const to = Math.min(samples.length, target + window);
  const step = Math.floor(sampleRate / 20) || 1; // 50 ms
  let best = target;
  let bestEnergy = Infinity;
  for (let i = from; i < to - step; i += step) {
    let e = 0;
    for (let j = i; j < i + step; j++) e += Math.abs(samples[j]);
    if (e < bestEnergy) {
      bestEnergy = e;
      best = i;
    }
  }
  return best;
}

/** Junta transcrições removendo repetições nas emendas. */
export function joinTranscripts(parts: string[]): string {
  const clean = parts.map((p) => (p || "").trim()).filter(Boolean);
  if (clean.length === 0) return "";
  let out = clean[0];
  for (let i = 1; i < clean.length; i++) {
    const next = clean[i];
    let overlap = 0;
    const max = Math.min(300, out.length, next.length);
    for (let len = max; len >= 25; len--) {
      if (out.slice(-len).toLowerCase() === next.slice(0, len).toLowerCase()) {
        overlap = len;
        break;
      }
    }
    out += "\n\n" + next.slice(overlap).trim();
  }
  return out.trim();
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
