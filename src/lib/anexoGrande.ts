// Preparo de anexos GRANDES no navegador, antes da leitura pelo servidor (ia-ler-anexo).
// A função do servidor recebe no máximo ~28 MB por chamada; aqui dividimos o
// arquivo em partes que cabem, sem perder conteúdo:
// - PDF: partes de até 16 páginas (e até 20 MB cada);
// - áudio/vídeo: trechos de 10 min em WAV 16 kHz mono (só a voz, leve para transcrever);
// - imagem: reduzida para no máximo 3000 px;
// - Word/planilha/apresentação: o mesmo arquivo sem as imagens embutidas (o texto fica intacto).

export const LIMITE_ENVIO = 28 * 1024 * 1024;
export const PAGINAS_POR_PARTE = 16;
const MAX_PARTE_PDF = 20 * 1024 * 1024;

export interface PartePdf {
  arquivo: File;
  paginaInicial: number;
  paginas: number;
}

/** Divide o PDF em partes de até 16 páginas e 20 MB (página gigante vai sozinha). */
export async function dividirPdf(file: File): Promise<PartePdf[]> {
  const { PDFDocument } = await import("pdf-lib");
  const origem = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  const total = origem.getPageCount();
  const base = file.name.replace(/\.pdf$/i, "");
  const partes: PartePdf[] = [];

  const montar = async (inicio: number, qtd: number): Promise<void> => {
    const novo = await PDFDocument.create();
    const idx = Array.from({ length: qtd }, (_, i) => inicio + i);
    const copiadas = await novo.copyPages(origem, idx);
    copiadas.forEach((p) => novo.addPage(p));
    const bytes = await novo.save();
    if (bytes.byteLength > MAX_PARTE_PDF && qtd > 1) {
      // Parte pesada (páginas escaneadas em alta resolução): divide ao meio.
      const metade = Math.ceil(qtd / 2);
      await montar(inicio, metade);
      await montar(inicio + metade, qtd - metade);
      return;
    }
    const nome = `${base} (p. ${inicio + 1}-${inicio + qtd}).pdf`;
    partes.push({
      arquivo: new File([bytes as BlobPart], nome, { type: "application/pdf" }),
      paginaInicial: inicio + 1,
      paginas: qtd,
    });
  };

  for (let i = 0; i < total; i += PAGINAS_POR_PARTE) {
    await montar(i, Math.min(PAGINAS_POR_PARTE, total - i));
  }
  return partes;
}

export async function contarPaginasPdf(file: File): Promise<number> {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  return doc.getPageCount();
}

/** Reduz a imagem (lado maior até 3000 px, JPEG) quando passa do limite de envio. */
export async function reduzirImagem(file: File, ladoMax = 3000): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * escala));
  const h = Math.max(1, Math.round(bitmap.height * escala));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível reduzir a imagem");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao reduzir a imagem"))), "image/jpeg", 0.85),
  );
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** Remove imagens/mídias embutidas de arquivos Office/LibreOffice (zip), mantendo todo o texto. */
export async function semMidiasEmbutidas(file: File): Promise<File> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  for (const nome of Object.keys(zip.files)) {
    if (/^(word|ppt|xl)\/media\//i.test(nome) || /^(word|ppt|xl)\/embeddings\//i.test(nome) || /^Pictures\//.test(nome)) {
      zip.remove(nome);
    }
  }
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  return new File([blob], file.name, { type: file.type });
}

const MINUTOS_POR_TRECHO = 10;
const TAXA_AUDIO = 16000;

function wavMono16(amostras: Float32Array, taxa: number): Blob {
  const buf = new ArrayBuffer(44 + amostras.length * 2);
  const v = new DataView(buf);
  const escrever = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  escrever(0, "RIFF");
  v.setUint32(4, 36 + amostras.length * 2, true);
  escrever(8, "WAVE");
  escrever(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, taxa, true);
  v.setUint32(28, taxa * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  escrever(36, "data");
  v.setUint32(40, amostras.length * 2, true);
  let o = 44;
  for (let i = 0; i < amostras.length; i++, o += 2) {
    const x = Math.max(-1, Math.min(1, amostras[i]));
    v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

/**
 * Áudio/vídeo grande: extrai só o som, em 16 kHz mono, e corta em trechos de
 * 10 minutos (cada um ~19 MB). Funciona com MP3, M4A, WAV, OGG, WEBM e o áudio
 * de vídeos MP4/WEBM suportados pelo navegador.
 */
export async function fatiarAudio(file: File): Promise<File[]> {
  const Ctx: typeof OfflineAudioContext | undefined =
    (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  if (!Ctx) throw new Error("Este navegador não consegue preparar áudio grande. Use o Chrome ou Edge.");
  const ctx = new Ctx(1, TAXA_AUDIO, TAXA_AUDIO);
  let audio: AudioBuffer;
  try {
    audio = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("Não consegui abrir o áudio deste arquivo. Converta para MP3 ou MP4 e tente de novo.");
  }
  // Mistura os canais em mono.
  const n = audio.length;
  const mono = new Float32Array(n);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const canal = audio.getChannelData(c);
    for (let i = 0; i < n; i++) mono[i] += canal[i] / audio.numberOfChannels;
  }
  const porTrecho = MINUTOS_POR_TRECHO * 60 * audio.sampleRate;
  const base = file.name.replace(/\.[^.]+$/, "");
  const trechos: File[] = [];
  for (let i = 0, k = 1; i < n; i += porTrecho, k++) {
    const wav = wavMono16(mono.subarray(i, Math.min(n, i + porTrecho)), audio.sampleRate);
    trechos.push(new File([wav], `${base} (parte ${k}).wav`, { type: "audio/wav" }));
  }
  return trechos;
}

/** Executa tarefas com no máximo `limite` ao mesmo tempo, preservando a ordem do resultado. */
export async function emParalelo<T, R>(itens: T[], limite: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(itens.length);
  let proximo = 0;
  const trabalhadores = Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (proximo < itens.length) {
      const i = proximo++;
      out[i] = await fn(itens[i], i);
    }
  });
  await Promise.all(trabalhadores);
  return out;
}
