const PADRAO_VARIAVEL = /\[\[([^\]]{1,80})\]\]/g;

/** Rótulos distintos, na ordem em que aparecem no HTML do modelo. */
export function extrairVariaveis(html: string): string[] {
  const vistos = new Set<string>();
  const ordem: string[] = [];
  const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html ?? "")) !== null) {
    const rotulo = m[1].trim();
    if (!rotulo || vistos.has(rotulo)) continue;
    vistos.add(rotulo);
    ordem.push(rotulo);
  }
  return ordem;
}

export { PADRAO_VARIAVEL };
