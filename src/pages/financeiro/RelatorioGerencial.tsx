// Relatório Gerencial — 9 métricas de gestão financeira
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BarChart3, FileText, Info } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import ModulePage from "@/components/layout/ModulePage";

const BRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PCT = (v: number) => `${(v * 100).toFixed(1)}%`;

type Periodo = "mes" | "3m" | "6m" | "ano" | "custom";

function range(k: Periodo, custom: { from: string; to: string }) {
  const hoje = new Date();
  const ate = hoje.toISOString().slice(0, 10);
  const y = hoje.getFullYear(), m = String(hoje.getMonth() + 1).padStart(2, "0");
  const shift = (mo: number) => { const d = new Date(hoje); d.setMonth(d.getMonth() + mo); return d.toISOString().slice(0, 10); };
  switch (k) {
    case "mes": return { from: `${y}-${m}-01`, to: ate };
    case "3m": return { from: shift(-3), to: ate };
    case "6m": return { from: shift(-6), to: ate };
    case "ano": return { from: `${y}-01-01`, to: ate };
    case "custom": return custom;
  }
}

function monthsBetween(from: string, to: string) {
  const a = new Date(from), b = new Date(to);
  return Math.max(1, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1);
}

const FIXO_KEYWORDS = /salar|aluguel|internet|condominio|contador|energia|anuidade|iptu/i;
const VAR_KEYWORDS = /imposto|tributo|fgts|inss|simples nacional|pgdas|custas|pericia|peri­cia/i;

export default function RelatorioGerencial() {
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const r = range(periodo, custom);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["rel-gerencial", r.from, r.to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fin_lancamentos")
        .select("id, tipo, valor, status, categoria, descricao, cliente_nome, data_vencimento, data_pagamento")
        .neq("status", "cancelado")
        .or(`data_vencimento.gte.${r.from},data_pagamento.gte.${r.from}`)
        .or(`data_vencimento.lte.${r.to},data_pagamento.lte.${r.to}`);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const k = useMemo(() => {
    const hoje = new Date().toISOString().slice(0, 10);
    const receitas = rows.filter((x) => x.tipo === "receita");
    const despesas = rows.filter((x) => x.tipo === "despesa");
    const pagos = new Set(["recebido", "pago"]);

    const receitaContratada = receitas.reduce((s, x) => s + Number(x.valor || 0), 0);
    const receitaRecebida = receitas.filter((x) => pagos.has(x.status)).reduce((s, x) => s + Number(x.valor || 0), 0);
    const devidoAteHoje = receitas.filter((x) => x.data_vencimento && x.data_vencimento <= hoje).reduce((s, x) => s + Number(x.valor || 0), 0);
    const vencidoNaoPago = receitas.filter((x) => x.data_vencimento && x.data_vencimento < hoje && !pagos.has(x.status)).reduce((s, x) => s + Number(x.valor || 0), 0);
    const inadimplencia = devidoAteHoje > 0 ? vencidoNaoPago / devidoAteHoje : 0;

    const despesaTotal = despesas.reduce((s, x) => s + Number(x.valor || 0), 0);
    const despesaPaga = despesas.filter((x) => x.data_pagamento).reduce((s, x) => s + Number(x.valor || 0), 0);
    const custoFixoTotal = despesas.filter((x) => FIXO_KEYWORDS.test(`${x.categoria ?? ""} ${x.descricao ?? ""}`)).reduce((s, x) => s + Number(x.valor || 0), 0);
    const custoVariavel = despesas.filter((x) => VAR_KEYWORDS.test(`${x.categoria ?? ""} ${x.descricao ?? ""}`)).reduce((s, x) => s + Number(x.valor || 0), 0);

    const meses = monthsBetween(r.from, r.to);
    const custoFixoMensal = custoFixoTotal / meses;
    const margemContribuicaoValor = receitaRecebida - custoVariavel;
    const margemContribuicaoPct = receitaRecebida > 0 ? margemContribuicaoValor / receitaRecebida : 0;
    const pontoEquilibrio = margemContribuicaoPct > 0 ? custoFixoMensal / margemContribuicaoPct : 0;

    const caixaDisponivel = receitaRecebida - despesaPaga;
    const folegoMeses = custoFixoMensal > 0 ? caixaDisponivel / custoFixoMensal : 0;

    const clientesPagantes = new Set(receitas.filter((x) => pagos.has(x.status)).map((x) => x.cliente_nome).filter(Boolean));
    const ticketMedio = clientesPagantes.size > 0 ? receitaRecebida / clientesPagantes.size : 0;

    return {
      receitaContratada, receitaRecebida, inadimplencia, custoFixoMensal, custoFixoTotal,
      margemContribuicaoValor, margemContribuicaoPct, pontoEquilibrio, caixaDisponivel, folegoMeses,
      ticketMedio, clientesPagantes: clientesPagantes.size, despesaTotal, despesaPaga, meses,
    };
  }, [rows, r.from, r.to]);

  function exportarPDF() {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text("Relatório Gerencial", 14, 15);
    doc.setFontSize(10);
    doc.text(`Período: ${r.from} a ${r.to} (${k.meses} mês(es))`, 14, 22);
    autoTable(doc, {
      startY: 28,
      head: [["Métrica", "Valor"]],
      body: [
        ["Receita contratada", BRL(k.receitaContratada)],
        ["Receita recebida", BRL(k.receitaRecebida)],
        ["Índice de inadimplência", PCT(k.inadimplencia)],
        ["Custo fixo mensal (média)", BRL(k.custoFixoMensal)],
        ["Margem de contribuição", `${BRL(k.margemContribuicaoValor)} (${PCT(k.margemContribuicaoPct)})`],
        ["Ponto de equilíbrio (receita/mês)", BRL(k.pontoEquilibrio)],
        ["Caixa disponível no período", BRL(k.caixaDisponivel)],
        ["Fôlego (meses cobertos)", `${k.folegoMeses.toFixed(1)} mês(es)`],
        ["Ticket médio por cliente pagante", `${BRL(k.ticketMedio)} (${k.clientesPagantes} clientes)`],
      ],
    });
    doc.save(`relatorio-gerencial-${r.from}_a_${r.to}.pdf`);
  }

  const cards: { label: string; value: string; hint?: string }[] = [
    { label: "Receita contratada", value: BRL(k.receitaContratada) },
    { label: "Receita recebida", value: BRL(k.receitaRecebida) },
    { label: "Inadimplência", value: PCT(k.inadimplencia), hint: "vencido / devido até hoje" },
    { label: "Custo fixo mensal", value: BRL(k.custoFixoMensal), hint: `média em ${k.meses}m` },
    { label: "Margem de contribuição", value: `${PCT(k.margemContribuicaoPct)}`, hint: BRL(k.margemContribuicaoValor) },
    { label: "Ponto de equilíbrio", value: BRL(k.pontoEquilibrio), hint: "receita/mês para cobrir fixo" },
    { label: "Caixa disponível", value: BRL(k.caixaDisponivel) },
    { label: "Fôlego", value: `${k.folegoMeses.toFixed(1)} m`, hint: "caixa / custo fixo mensal" },
    { label: "Ticket médio", value: BRL(k.ticketMedio), hint: `${k.clientesPagantes} clientes pagantes` },
  ];

  return (
    <ModulePage title="Relatório Gerencial" description="Visão executiva com 9 métricas-chave" icon={BarChart3}>
      <div className="space-y-4">
        <Card>
          <CardContent className="pt-6 flex flex-wrap gap-2 items-center">
            {(["mes", "3m", "6m", "ano", "custom"] as Periodo[]).map((p) => (
              <Button key={p} size="sm" variant={periodo === p ? "default" : "outline"} onClick={() => setPeriodo(p)}>
                {p === "mes" ? "Mês" : p === "3m" ? "3M" : p === "6m" ? "6M" : p === "ano" ? "Ano" : "Personalizado"}
              </Button>
            ))}
            {periodo === "custom" && (
              <>
                <Input type="date" className="w-40" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
                <Input type="date" className="w-40" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
              </>
            )}
            <div className="flex-1" />
            <Button variant="outline" size="sm" onClick={exportarPDF}><FileText className="h-4 w-4 mr-1" /> PDF</Button>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((c) => (
            <Card key={c.label}>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{c.label}</CardTitle></CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{isLoading ? "…" : c.value}</div>
                {c.hint && <div className="text-xs text-muted-foreground mt-1">{c.hint}</div>}
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><Info className="h-4 w-4" /> Retorno sobre investimentos</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Catalogação de investimentos (marketing, ferramentas, eventos, contratações) × resultado obtido —
              em construção. Use a aba <strong>Custas & Despesas</strong> para categorizar seus investimentos por
              natureza; próxima versão trará ROI automático por linha.
            </p>
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
