// Utilidades de normalização e cruzamento de usuários Intranet x ADVBox.
// Usado por tarefas-colaboradores-sync, tarefas-responsaveis-vincular e relatórios.

export function norm(v: string | null | undefined): string {
  return (v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Telefone BR normalizado: 55 + DDD + número. */
export function normalizePhoneBR(raw: string | null | undefined): string | null {
  let d = (raw || "").replace(/\D/g, "");
  if (!d) return null;
  d = d.replace(/^0+/, "");
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.length === 10) {
    const ddd = d.slice(0, 2);
    const rest = d.slice(2);
    if (/^[6-9]/.test(rest)) d = `${ddd}9${rest}`;
  }
  if (d.length !== 10 && d.length !== 11) return null;
  return `55${d}`;
}

export function normalizeCPF(raw: string | null | undefined): string | null {
  const d = (raw || "").replace(/\D/g, "");
  return d.length === 11 ? d : null;
}

const STOP = new Set(["da", "de", "do", "das", "dos", "e", "d", "jr", "junior", "filho", "neto"]);

export function nameTokens(n: string | null | undefined): string[] {
  return norm(n).split(" ").filter((t) => t.length > 1 && !STOP.has(t));
}

function tokenMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const min = Math.min(a.length, b.length);
  if (min >= 3 && (a.startsWith(b) || b.startsWith(a))) return true; // nomes abreviados
  return false;
}

/**
 * Similaridade de nomes tolerante a abreviações, acentos e ordem.
 * Retorna 0..1. >= 0.6 com sobrenome em comum é considerado o mesmo usuário.
 */
export function nameScore(a: string | null | undefined, b: string | null | undefined): number {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  let hits = 0;
  const used = new Set<number>();
  for (const x of ta) {
    const idx = tb.findIndex((y, i) => !used.has(i) && tokenMatch(x, y));
    if (idx >= 0) { used.add(idx); hits++; }
  }
  const base = hits / Math.min(ta.length, tb.length);
  const primeiroOk = tokenMatch(ta[0], tb[0]);
  const sobrenomeOk = tokenMatch(ta[ta.length - 1], tb[tb.length - 1]);
  if (!primeiroOk && !sobrenomeOk) return Math.min(base, 0.4);
  return base;
}

export function mesmaPessoa(a: string | null | undefined, b: string | null | undefined): boolean {
  return nameScore(a, b) >= 0.6;
}

export type CritVinculo = "id" | "email" | "cpf" | "telefone" | "nome" | null;

/** Escolhe o melhor candidato por nome dentro de uma lista. */
export function melhorPorNome<T>(nome: string, itens: T[], getNome: (i: T) => string | null): { item: T; score: number } | null {
  let best: { item: T; score: number } | null = null;
  for (const it of itens) {
    const s = nameScore(nome, getNome(it));
    if (s >= 0.6 && (!best || s > best.score)) best = { item: it, score: s };
  }
  return best;
}
