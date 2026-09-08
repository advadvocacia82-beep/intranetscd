/// <reference lib="webworker" />
// Extrai o áudio (mono 16 kHz, WAV) fora da thread principal, para a interface
// nunca travar durante a etapa "Extraindo áudio".
import { decodeToMono16k, splitIntoChunks } from "@/lib/mediaAudio";

type EntradaMsg = { file: File };

self.onmessage = async (ev: MessageEvent<EntradaMsg>) => {
  try {
    const { file } = ev.data;
    const samples = await decodeToMono16k(file, (p) =>
      self.postMessage({ tipo: "progresso", valor: p })
    );
    const chunks = splitIntoChunks(samples);
    self.postMessage({
      tipo: "pronto",
      partes: chunks.map((c) => ({
        blob: c.blob,
        startSeconds: c.startSeconds,
        index: c.index,
      })),
    });
  } catch (e) {
    self.postMessage({
      tipo: "erro",
      mensagem: e instanceof Error ? e.message : String(e),
    });
  }
};
