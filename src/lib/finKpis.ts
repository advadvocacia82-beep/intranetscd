// Helper único de KPIs financeiros — usado pelo Financeiro Principal
// (src/pages/financeiro/Financeiro.tsx) e pelo Painel ADVBOX
// (src/pages/financeiro/PainelAdvbox.tsx) para garantir paridade absoluta.
//
// Recebe linhas vindas da view `fin_view_unificada`
// (formato `FinLancamento` em src/hooks/useFinanceiroLocal.ts).

import { hojeFortaleza } from "@/lib/inadimplencia";
import { parseISO } from "date-fns";

export type FinKpiRow = {
  tipo: "receita" | "despesa" | string;
  status: string | null;
  valor: number | string | null;
  data_vencimento: string | null;
  data_pagamento: string | null;
};

export type FinKpis = {
  // bases
  receitas: number;          // soma de receitas ativas (qualquer status ≠ cancelado)
  despesas: number;          // soma de despesas ativas (qualquer status ≠ cancelado)
  recebido: number;          // receitas pagas/recebidas com data_pagamento
  pagas: number;             // despesas com data_pagamento
  aReceber: number;          // receitas ativas com status ≠ pago/recebido
  // derivados
  saldo: number;             // recebido − pagas
  pendentes: { valor: number; count: number };
  inadimplentes: { valor: number; count: number };
  atrasados: { valor: number; count: number }; // alias semântico p/ ADVBOX
  lancamentos: number;
};

const PAGOS = new Set(["pago", "recebido"]);

export function computeFinKpis(rows: FinKpiRow[]): FinKpis {
  const today = new Date();
  const ativos = rows.filter((l) => l.status !== "cancelado");

  let receitas = 0, despesas = 0, recebido = 0, pagas = 0, aReceber = 0;
  const hojeStrFortaleza = hojeFortaleza();
  let pendValor = 0, pendCount = 0;
  let inadValor = 0, inadCount = 0;

  for (const l of ativos) {
    const v = Number(l.valor || 0);
    if (l.tipo === "receita") {
      receitas += v;
      if (PAGOS.has(String(l.status)) && l.data_pagamento) {
        recebido += v;
      } else {
        aReceber += v;
        pendValor += v;
        pendCount += 1;
        if (l.data_vencimento && String(l.data_vencimento).slice(0, 10) < hojeStrFortaleza) {
          inadValor += v;
          inadCount += 1;
        }
      }
    } else if (l.tipo === "despesa") {
      despesas += v;
      if (l.data_pagamento) pagas += v;
    }
  }

  return {
    receitas,
    despesas,
    recebido,
    pagas,
    aReceber,
    saldo: recebido - pagas,
    pendentes: { valor: pendValor, count: pendCount },
    inadimplentes: { valor: inadValor, count: inadCount },
    atrasados: { valor: inadValor, count: inadCount },
    lancamentos: ativos.length,
  };
}
