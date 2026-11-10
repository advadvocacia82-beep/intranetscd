// Utilitários puros do upload de modelos (usados pela função e pelos testes).

/** Troca imagens embutidas por referências curtas antes de enviar o HTML à IA. */
export function protegerImagens(html: string): { html: string; imagens: string[] } {
  const imagens: string[] = [];
  const out = html.replace(/(<img\b[^>]*?\ssrc=)(["'])(data:[^"']+)\2/gi, (_m, ini, q, src) => {
    imagens.push(src);
    return `${ini}${q}__IMG_${imagens.length - 1}__${q}`;
  });
  return { html: out, imagens };
}

/** Restaura as imagens originais; referência desconhecida é removida. */
export function restaurarImagens(html: string, imagens: string[]): string {
  return html.replace(/__IMG_(\d+)__/g, (_m, i) => imagens[Number(i)] ?? "");
}

/** Marcadores {{chave}} do catálogo e [[Rótulo]] de preenchimento manual. */
export function marcadoresDoHtml(html: string): { catalogo: string[]; manuais: string[] } {
  const uniq = (re: RegExp) =>
    Array.from(new Set([...html.matchAll(re)].map((m) => m[1].replace(/<[^>]*>/g, "").trim()).filter(Boolean)));
  return {
    catalogo: uniq(/\{\{\s*([^{}\n]{1,80}?)\s*\}\}/g),
    manuais: uniq(/\[\[([^\[\]\n]{1,80})\]\]/g),
  };
}
