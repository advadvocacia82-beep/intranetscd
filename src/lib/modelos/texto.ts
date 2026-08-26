// Utilitários de texto do módulo Modelos de Documentos.

/** Normaliza para comparação: sem acentos, minúsculas, espaços colapsados. */
export function normalizar(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "24 set 2025" */
export function dataCurtaPtBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d
    .toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })
    .replace(/\./g, "");
}

/** "24/09/2025 às 14:32" */
export function dataHoraPtBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

/** Slug em minúsculas, sem acento, com hífens. */
export function slugificar(valor: string): string {
  const base = normalizar(valor).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base || "modelo";
}

/** Remove scripts/eventos inline antes de renderizar HTML de modelo na miniatura. */
export function limparHtmlParaPreview(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/ on[a-z]+="[^"]*"/gi, "")
    .replace(/ on[a-z]+='[^']*'/gi, "");
}
