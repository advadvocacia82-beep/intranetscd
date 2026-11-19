// Opções da Pesquisa de Satisfação. Mantenha em sincronia com supabase/functions/satisfacao-publica.
export const COMO_CONHECEU = ["Indicação de cliente", "Indicação de amigo ou familiar", "Instagram", "Facebook", "Google", "WhatsApp", "Evento ou palestra", "Outro"] as const;
export const MOTIVOS = ["Confiança", "Especialização na área", "Indicação", "Atendimento humanizado", "Resultados de outros clientes", "Localização", "Honorários", "Outro"] as const;
export const AREAS = ["Direitos do Autista / Saúde", "Previdenciário (INSS)", "Trabalhista", "Bancário / Consumidor", "Família", "Cível", "Outra"] as const;
export const ehIndicacao = (c: string) => c.startsWith("Indicação");

export type RespostaSatisfacao = {
  como_conheceu: string; quem_indicou: string | null; motivos: string[]; area_juridica: string;
  nota_atendimento: number; nota_comunicacao: number; nota_geral: number; nota_indicaria: number;
};

/** NPS: % promotores (9–10) − % detratores (0–6). */
export function calcularNps(notas: number[]): number | null {
  if (!notas.length) return null;
  const p = notas.filter((n) => n >= 9).length, d = notas.filter((n) => n <= 6).length;
  return Math.round(((p - d) / notas.length) * 100);
}

export function media(notas: number[]): number | null {
  return notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null;
}

export function contarPor(valores: string[]): { nome: string; total: number }[] {
  const m = new Map<string, number>();
  valores.forEach((v) => v && m.set(v, (m.get(v) ?? 0) + 1));
  return [...m.entries()].map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
}
