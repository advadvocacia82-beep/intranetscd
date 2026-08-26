// docai/chunk.ts — divisão do texto em trechos indexáveis (~800-1500 tokens).
import type { TrechoBruto } from "./extract.ts";

export interface Chunk {
  page: number | null;
  sheet: string | null;
  index: number;
  content: string;
}

const CHARS_ALVO = 4800;   // ≈ 1200 tokens
const CHARS_MIN = 3200;    // ≈ 800 tokens
const OVERLAP = 400;       // sobreposição para não cortar contexto
const MAX_CHUNKS_ARQUIVO = 400;

function dividirTexto(texto: string): string[] {
  const t = texto.trim();
  if (t.length <= CHARS_ALVO * 1.25) return t ? [t] : [];

  const paragrafos = t.split(/\n{2,}/);
  const blocos: string[] = [];
  let atual = "";

  const empurrar = () => {
    const limpo = atual.trim();
    if (limpo) blocos.push(limpo);
    atual = "";
  };

  for (const p of paragrafos) {
    let par = p.trim();
    if (!par) continue;

    // parágrafo gigante: corta por frase
    if (par.length > CHARS_ALVO * 1.5) {
      const frases = par.split(/(?<=[.!?;:])\s+/);
      for (const f of frases) {
        if (atual.length + f.length + 1 > CHARS_ALVO && atual.length >= CHARS_MIN) {
          const cauda = atual.slice(-OVERLAP);
          empurrar();
          atual = cauda + " ";
        }
        atual += (atual ? " " : "") + f;
      }
      continue;
    }

    if (atual.length + par.length + 2 > CHARS_ALVO && atual.length >= CHARS_MIN) {
      const cauda = atual.slice(-OVERLAP);
      empurrar();
      atual = cauda + "\n\n";
    }
    atual += (atual ? "\n\n" : "") + par;
  }
  empurrar();
  return blocos;
}

/** Converte os trechos brutos (páginas/abas) em chunks numerados sequencialmente. */
export function gerarChunks(trechos: TrechoBruto[]): Chunk[] {
  const out: Chunk[] = [];
  for (const t of trechos) {
    for (const bloco of dividirTexto(t.text)) {
      if (out.length >= MAX_CHUNKS_ARQUIVO) return out;
      out.push({
        page: t.page ?? null,
        sheet: t.sheet ?? null,
        index: out.length,
        content: bloco,
      });
    }
  }
  return out;
}
