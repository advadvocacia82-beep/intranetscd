/// <reference lib="webworker" />
// Divide o áudio já decodificado em partes e gera os WAV fora da thread principal.
// A decodificação em si acontece na thread principal, porque AudioContext e
// OfflineAudioContext não existem dentro de um Web Worker.
import { splitIntoChunks } from "@/lib/mediaAudio";

type EntradaMsg = { samples: Float32Array; sampleRate: number };

self.onmessage = (ev: MessageEvent<EntradaMsg>) => {
  try {
    const { samples, sampleRate } = ev.data;
    const chunks = splitIntoChunks(samples, sampleRate);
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
