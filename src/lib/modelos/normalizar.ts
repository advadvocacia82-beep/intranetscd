/**
 * Mesma regra usada em doc_variaveis.rotulo_norm (gatilho doc_rotulo_norm):
 * minúsculas, sem acentos, espaços colapsados, sem espaços nas pontas.
 * Nunca compare rótulos crus — sempre passe por aqui.
 */
export function normalizarRotulo(s: string): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
