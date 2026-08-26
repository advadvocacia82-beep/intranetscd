/**
 * Remove as marcações do motor (classes var-preenchida/var-vazia e data-var),
 * deixando só o conteúdo. Usado na exportação em docx e pdf.
 */
export function limparParaExport(html: string): string {
  let saida = html ?? "";

  // Remove os spans do motor preservando o conteúdo interno.
  saida = saida.replace(
    /<span\b[^>]*class="[^"]*\bvar-(?:preenchida|vazia)\b[^"]*"[^>]*>([\s\S]*?)<\/span>/gi,
    "$1"
  );

  // Resquícios: atributo data-var e as classes soltas em outros elementos.
  saida = saida.replace(/\s*data-var="[^"]*"/gi, "");
  saida = saida.replace(/\s*class="([^"]*)"/gi, (match, classes: string) => {
    const restantes = classes
      .split(/\s+/)
      .filter((c) => c && c !== "var-preenchida" && c !== "var-vazia");
    return restantes.length ? ` class="${restantes.join(" ")}"` : "";
  });

  return saida;
}
