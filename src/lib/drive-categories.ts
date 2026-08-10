// Categorias documentais controladas do gerenciador documental jurídico.
// A IA só pode escolher uma destas chaves (enum fechado).

export const DOCUMENT_CATEGORIES = [
  { key: "documentos_pessoais", folder: "Documentos Pessoais", label: "Documentos Pessoais" },
  { key: "contratos_procuracoes", folder: "Contratos e Procurações", label: "Contratos e Procurações" },
  { key: "peticoes", folder: "Petições", label: "Petições" },
  { key: "documentos_judiciais", folder: "Documentos Judiciais", label: "Documentos Judiciais" },
  { key: "previdenciario", folder: "Previdenciário", label: "Previdenciário" },
  { key: "documentos_medicos", folder: "Documentos Médicos", label: "Documentos Médicos" },
  { key: "financeiro", folder: "Financeiro", label: "Financeiro" },
  { key: "provas", folder: "Provas", label: "Provas" },
  { key: "trabalhista", folder: "Trabalhista", label: "Trabalhista" },
  { key: "familia", folder: "Família", label: "Família" },
  { key: "outros", folder: "Outros Documentos", label: "Outros Documentos" },
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number]["key"];

export const CATEGORY_MAP: Record<string, { folder: string; label: string }> = Object.fromEntries(
  DOCUMENT_CATEGORIES.map((c) => [c.key, { folder: c.folder, label: c.label }]),
);

export function categoryLabel(key?: string | null) {
  if (!key) return "—";
  return CATEGORY_MAP[key]?.label ?? key;
}

export function categoryFolderName(key: string) {
  return CATEGORY_MAP[key]?.folder ?? "Outros Documentos";
}

/** Limiares de confiança (0..1) */
export const CONFIDENCE_AUTO = 0.85;
export const CONFIDENCE_REVIEW = 0.6;

/** Normaliza nome de pasta para comparação (sem acento, sem caixa, sem pontuação) */
export function normalizeFolderName(name: string) {
  return (name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
