/**
 * Apoio da tela Inadimplência: faixas de atraso e agrupamento por cliente.
 * Funções puras (sem React) para poderem ser testadas.
 */
export type FaixaKey = "todas" | "0-30" | "31-60" | "61-90" | "90+";

export const FAIXAS: Array<{ k: FaixaKey; label: string; min: number; max: number }> = [
  { k: "todas", label: "Todos", min: 0, max: Infinity },
  { k: "0-30", label: "1 a 30 dias", min: 1, max: 30 },
  { k: "31-60", label: "31 a 60 dias", min: 31, max: 60 },
  { k: "61-90", label: "61 a 90 dias", min: 61, max: 90 },
  { k: "90+", label: "Mais de 90 dias", min: 91, max: Infinity },
];

export function pertenceFaixa(dias: number, k: FaixaKey): boolean {
  const f = FAIXAS.find((x) => x.k === k);
  return !f || (dias >= f.min && dias <= f.max);
}

/** Quantidade e total por faixa (a faixa "Todos" soma tudo). */
export function resumoFaixas<T extends { diasAtraso: number; valor: number }>(rows: T[]) {
  return FAIXAS.map((f) => {
    const sel = rows.filter((r) => pertenceFaixa(r.diasAtraso, f.k));
    return { ...f, qtd: sel.length, total: Math.round(sel.reduce((s, r) => s + Number(r.valor || 0), 0) * 100) / 100 };
  });
}

/** Cor do selo de atraso: amarelo até 30 dias, laranja até 60, vermelho acima. */
export function toneAtraso(dias: number): "amber" | "orange" | "red" {
  return dias <= 30 ? "amber" : dias <= 60 ? "orange" : "red";
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export interface GrupoCliente<T> {
  key: string;
  nome: string;
  cpf: string | null;
  phone: string | null;
  email: string | null;
  titulos: T[];
  total: number;
  maxAtraso: number;
  vencMaisAntigo: string | null;
}

type Agrupavel = {
  id: string; cliente_nome: string | null; cpf: string | null; phone: string | null; email: string | null;
  valor: number; diasAtraso: number; data_vencimento: string | null;
};

export type OrdemGrupo = "venc_asc" | "atraso_desc" | "valor_desc";

/** Junta os títulos do mesmo cliente (por CPF/CNPJ; sem CPF, pelo nome; senão fica sozinho). */
export function agruparPorCliente<T extends Agrupavel>(rows: T[], ordem: OrdemGrupo = "valor_desc"): GrupoCliente<T>[] {
  const mapa = new Map<string, GrupoCliente<T>>();
  for (const r of rows) {
    const doc = String(r.cpf ?? "").replace(/\D/g, "");
    const nome = semAcento(String(r.cliente_nome ?? ""));
    const key = doc.length >= 11 ? `d:${doc}` : nome ? `n:${nome}` : `i:${r.id}`;
    let g = mapa.get(key);
    if (!g) {
      g = { key, nome: r.cliente_nome || "Cliente não identificado", cpf: r.cpf, phone: r.phone, email: r.email, titulos: [], total: 0, maxAtraso: 0, vencMaisAntigo: null };
      mapa.set(key, g);
    }
    g.titulos.push(r);
    g.total += Number(r.valor || 0);
    g.maxAtraso = Math.max(g.maxAtraso, r.diasAtraso);
    g.cpf = g.cpf || r.cpf;
    g.phone = g.phone || r.phone;
    g.email = g.email || r.email;
    if (r.data_vencimento && (!g.vencMaisAntigo || r.data_vencimento < g.vencMaisAntigo)) g.vencMaisAntigo = r.data_vencimento;
  }
  const lista = Array.from(mapa.values()).map((g) => ({
    ...g,
    total: Math.round(g.total * 100) / 100,
    titulos: g.titulos.slice().sort((a, b) => String(a.data_vencimento ?? "").localeCompare(String(b.data_vencimento ?? ""))),
  }));
  lista.sort((a, b) => {
    if (ordem === "atraso_desc") return b.maxAtraso - a.maxAtraso || b.total - a.total;
    if (ordem === "venc_asc") return String(a.vencMaisAntigo ?? "").localeCompare(String(b.vencMaisAntigo ?? "")) || b.total - a.total;
    return b.total - a.total || b.maxAtraso - a.maxAtraso;
  });
  return lista;
}
