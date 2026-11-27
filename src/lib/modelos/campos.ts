import { normalizarMarcadores } from "./extrair";
/**
 * Campos dinâmicos escritos no formato curto `{{cliente.nome}}`.
 *
 * O motor de preenchimento (PASSO 2) trabalha com `[[Rótulo]]`; os apelidos
 * pontuados estão cadastrados em doc_variavel_aliases, então basta converter
 * a sintaxe antes de resolver. O modelo salvo mantém a escrita original.
 */

export const PADRAO_CAMPO_CHAVES = /\{\{\s*([^{}\n]{1,80}?)\s*\}\}/g;

/** `{{cliente.nome}}` → `[[cliente.nome]]`, para o motor de variáveis. */
export function chavesParaMarcadores(html: string): string {
  if (!html || !html.includes("{")) return html ?? ""; // "{" e não "{{": o Word pode separar as duas chaves
  // Primeiro no nível do TEXTO: junta `{{...}}` quebrado por negrito/fonte do Word. A regex abaixo
  // fica só como reserva (ambiente sem DOM).
  html = normalizarMarcadores(html);
  return html.replace(new RegExp(PADRAO_CAMPO_CHAVES.source, "g"), (_m, chave: string) =>
    `[[${String(chave).trim()}]]`
  );
}

export function temCampoChaves(html: string): boolean {
  return !!html && new RegExp(PADRAO_CAMPO_CHAVES.source).test(html);
}
