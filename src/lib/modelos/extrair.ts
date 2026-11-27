const PADRAO_VARIAVEL = /\[\[([^\]]{1,80})\]\]/g;

/** `[[Rótulo]]` ou `{{chave}}` no TEXTO do parágrafo (as tags de formatação já foram ignoradas). */
const PADRAO_QUALQUER = /\[\[([^\]]{1,80})\]\]|\{\{\s*([^{}\n]{1,80}?)\s*\}\}/g;

/**
 * Junta marcadores quebrados por formatação inline do Word/editor — tanto `[[...]]` quanto `{{...}}`
 * (o Word divide "{{cli_nome}}" em runs com negrito/fonte diferentes). `{{chave}}` sai como `[[chave]]`,
 * o formato do motor de preenchimento; antes, `{{` dividido saía literal no documento final.
 */
export function normalizarMarcadores(html: string): string {
  if (typeof DOMParser === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocos = doc.body.querySelectorAll("p, h1, h2, h3, h4, li, td, th");
  for (const bloco of blocos) {
    if (bloco.querySelector("p, li, td, th")) continue;
    const walker = doc.createTreeWalker(bloco, 4);
    const nos: { no: Node; inicio: number; fim: number }[] = [];
    let total = "";
    let no: Node | null;
    while ((no = walker.nextNode())) {
      const texto = no.textContent ?? "";
      nos.push({ no, inicio: total.length, fim: total.length + texto.length });
      total += texto;
    }
    const matches = [...total.matchAll(new RegExp(PADRAO_QUALQUER.source, "g"))].reverse();
    for (const match of matches) {
      const inicio = match.index ?? 0;
      const fim = inicio + match[0].length;
      const ehChaves = match[2] !== undefined;
      const substituto = ehChaves ? `[[${match[2].trim()}]]` : match[0];
      const primeiro = nos.find((n) => n.inicio <= inicio && n.fim > inicio);
      const ultimo = nos.find((n) => n.inicio < fim && n.fim >= fim);
      if (!primeiro || !ultimo) continue;
      if (primeiro.no === ultimo.no && !ehChaves) continue; // [[...]] inteiro num só trecho: nada a fazer
      const range = doc.createRange();
      range.setStart(primeiro.no, inicio - primeiro.inicio);
      range.setEnd(ultimo.no, fim - ultimo.inicio);
      range.deleteContents();
      range.insertNode(doc.createTextNode(substituto));
    }
    bloco.normalize();
  }
  return doc.body.innerHTML;
}

/** Rótulos distintos, na ordem em que aparecem no HTML do modelo. */
export function extrairVariaveis(html: string): string[] {
  const vistos = new Set<string>();
  const ordem: string[] = [];
  const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
  let m: RegExpExecArray | null;
  const normalizado = normalizarMarcadores(html ?? "");
  const texto = typeof DOMParser === "undefined"
    ? normalizado
    : new DOMParser().parseFromString(normalizado, "text/html").body.textContent ?? "";
  while ((m = regex.exec(texto)) !== null) {
    const rotulo = m[1].trim();
    if (!rotulo || vistos.has(rotulo)) continue;
    vistos.add(rotulo);
    ordem.push(rotulo);
  }
  return ordem;
}

export { PADRAO_VARIAVEL };
