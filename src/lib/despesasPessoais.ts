/** Despesas pessoais (controle privado de cada usuário). Funções puras, testadas. */

export const CATEGORIAS_PESSOAIS = [
  "Moradia",
  "Alimentação",
  "Transporte",
  "Saúde",
  "Educação",
  "Lazer",
  "Cartão de crédito",
  "Contas (água, luz, internet)",
  "Filhos",
  "Impostos e taxas",
  "Outros",
] as const;

export const FORMAS_PAGAMENTO = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Boleto", "Débito automático"] as const;

export interface DespesaPessoal {
  id: string;
  descricao: string;
  valor: number;
  data: string; // YYYY-MM-DD
  categoria: string;
  forma_pagamento: string | null;
  pago: boolean;
  observacao: string | null;
}

/** Valor digitado em pt-BR ("1.234,56", "R$ 50", "50.5") → número com 2 casas, ou null se inválido. */
export function lerValor(texto: string): number | null {
  let s = String(texto ?? "").replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/** Primeiro e último dia do mês "YYYY-MM" (texto, sem fuso). */
export function limitesDoMes(mes: string): { inicio: string; fim: string } {
  const [y, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const p2 = (n: number) => String(n).padStart(2, "0");
  return { inicio: `${y}-${p2(m)}-01`, fim: `${y}-${p2(m)}-${p2(ultimo)}` };
}

/** Desloca o mês "YYYY-MM" em `delta` meses. */
export function mesDeslocado(mes: string, delta: number): string {
  const [y, m] = mes.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function rotuloMes(mes: string): string {
  const nomes = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const [y, m] = mes.split("-").map(Number);
  return `${nomes[m - 1]} de ${y}`;
}

export interface ResumoMes {
  total: number;
  pago: number;
  aPagar: number;
  quantidade: number;
  porCategoria: Array<{ categoria: string; valor: number; percentual: number }>;
}

/** Totais do mês somados em centavos (sem erro de arredondamento). */
export function resumirMes(despesas: DespesaPessoal[]): ResumoMes {
  let total = 0, pago = 0;
  const cat = new Map<string, number>();
  for (const d of despesas) {
    const c = Math.round(Number(d.valor || 0) * 100);
    total += c;
    if (d.pago) pago += c;
    cat.set(d.categoria || "Outros", (cat.get(d.categoria || "Outros") || 0) + c);
  }
  const porCategoria = [...cat.entries()]
    .map(([categoria, v]) => ({ categoria, valor: v / 100, percentual: total ? Math.round((v / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.valor - a.valor || a.categoria.localeCompare(b.categoria));
  return { total: total / 100, pago: pago / 100, aPagar: (total - pago) / 100, quantidade: despesas.length, porCategoria };
}

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** "2026-12-02" → "02/12/2026" sem passar por Date (nunca muda o dia). */
export function dataBr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "—";
}
