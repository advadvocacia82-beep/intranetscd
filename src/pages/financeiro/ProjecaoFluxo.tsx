// Projeção de Fluxo de Caixa — próximos 90 dias.
// Combina:
// - Despesas fixas/mensais que se repetem a cada mês (média histórica)
// - Receitas de mensalidade que se repetem a cada mês
// - Lançamentos pendentes com data_vencimento futura
// Alerta se projeção fica negativa.

import { useMemo } from "react";
import ModulePage from "@/components/layout/ModulePage";
import PageGuide from "@/components/help/PageGuide";
import { HELP_CONTENT } from "@/components/help/helpContent";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { TrendingUp, AlertTriangle, DollarSign, Calendar } from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ReferenceLine,
} from "recharts";
import { useFinLancamentos } from "@/hooks/useFinanceiroLocal";
import { addDays, format, parseISO, startOfDay, subMonths, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

interface PontoProjecao {
  data: string;
  dataLabel: string;
  saldo: number;
  receitas_dia: number;
  despesas_dia: number;
  saldo_acumulado: number;
}

export default function ProjecaoFluxo() {
  // Carregamos últimos 6 meses (para média) e os próximos 3 meses (pendentes futuros)
  const hoje = startOfDay(new Date());
  const inicio6m = subMonths(hoje, 6);
  const fim90d = addDays(hoje, 90);

  const { data: lancamentos = [], isLoading } = useFinLancamentos({
    start: format(inicio6m, "yyyy-MM-dd"),
    end: format(fim90d, "yyyy-MM-dd"),
  });

  const projecao: PontoProjecao[] = useMemo(() => {
    if (lancamentos.length === 0) return [];

    // 1) Saldo de partida = soma de pagos/recebidos até hoje
    const realizados = lancamentos.filter((l) => {
      const dpag = l.data_pagamento;
      if (!dpag) return false;
      return parseISO(dpag) <= hoje && l.status !== "cancelado";
    });
    let saldoInicial = 0;
    for (const l of realizados) {
      const v = Number(l.valor || 0);
      saldoInicial += l.tipo === "receita" ? v : -v;
    }

    // 2) Despesas fixas: média mensal dos últimos 6 meses (subtipo_despesa='fixa' OU 'salario' OU 'imposto' OU 'associado')
    const fixas = lancamentos.filter((l) =>
      l.tipo === "despesa" &&
      (l.subtipo_despesa === "fixa" || l.subtipo_despesa === "salario" ||
       l.subtipo_despesa === "imposto" || l.subtipo_despesa === "associado") &&
      l.data_pagamento &&
      parseISO(l.data_pagamento) >= inicio6m &&
      parseISO(l.data_pagamento) <= hoje &&
      l.status !== "cancelado"
    );
    const totalFixas6m = fixas.reduce((s, l) => s + Number(l.valor || 0), 0);
    const mediaFixaMensal = totalFixas6m / 6;
    const fixaDiaria = mediaFixaMensal / 30;

    // 3) Receitas de mensalidade: média mensal
    const mensalidades = lancamentos.filter((l) =>
      l.tipo === "receita" &&
      l.subtipo_receita === "honorarios_mensalidade" &&
      l.data_pagamento &&
      parseISO(l.data_pagamento) >= inicio6m &&
      parseISO(l.data_pagamento) <= hoje &&
      l.status !== "cancelado"
    );
    const totalMens6m = mensalidades.reduce((s, l) => s + Number(l.valor || 0), 0);
    const mediaMensMensal = totalMens6m / 6;
    const mensDiaria = mediaMensMensal / 30;

    // 4) Pendentes futuros (data_vencimento > hoje)
    const pendentes = lancamentos.filter((l) => {
      const dv = l.data_vencimento;
      if (!dv) return false;
      const dvDate = parseISO(dv);
      return dvDate > hoje && dvDate <= fim90d &&
        (l.status === "pendente" || l.status === "atrasado");
    });

    // 5) Construir 90 pontos (hoje + 90 dias)
    const pontos: PontoProjecao[] = [];
    let saldoAcum = saldoInicial;
    for (let i = 0; i <= 90; i++) {
      const dia = addDays(hoje, i);
      const diaStr = format(dia, "yyyy-MM-dd");

      // Receitas/despesas previstas para o dia
      let receitasDia = mensDiaria; // distribuição uniforme da média histórica
      let despesasDia = fixaDiaria;

      // Adiciona pendentes específicos do dia
      for (const p of pendentes) {
        if (p.data_vencimento?.slice(0, 10) === diaStr) {
          const v = Number(p.valor || 0);
          if (p.tipo === "receita") receitasDia += v;
          else despesasDia += v;
        }
      }

      const saldoDia = receitasDia - despesasDia;
      saldoAcum += saldoDia;

      pontos.push({
        data: diaStr,
        dataLabel: format(dia, "dd/MM", { locale: ptBR }),
        saldo: saldoDia,
        receitas_dia: receitasDia,
        despesas_dia: despesasDia,
        saldo_acumulado: saldoAcum,
      });
    }
    return pontos;
  }, [lancamentos, hoje, inicio6m, fim90d]);

  const dadosNegativos = projecao.filter((p) => p.saldo_acumulado < 0);
  const primeiraNegativa = dadosNegativos[0];
  const saldoFinal = projecao[projecao.length - 1]?.saldo_acumulado || 0;
  const saldoHoje = projecao[0]?.saldo_acumulado || 0;

  return (
    <ModulePage
      title="Projeção de Fluxo de Caixa"
      description="Estimativa para os próximos 90 dias com base em despesas fixas/recorrentes e mensalidades"
      icon={TrendingUp}
    >
      <PageGuide id="/financeiro/projecao" entry={HELP_CONTENT["/financeiro/projecao"]} />
      <div className="space-y-4">
        {/* KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <DollarSign className="w-3 h-3" /> Saldo hoje
              </div>
              <div className={`text-base font-semibold ${saldoHoje >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                {formatBRL(saldoHoje)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Projeção 30 dias
              </div>
              <div className={`text-base font-semibold ${(projecao[30]?.saldo_acumulado || 0) >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                {formatBRL(projecao[30]?.saldo_acumulado || 0)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Projeção 60 dias
              </div>
              <div className={`text-base font-semibold ${(projecao[60]?.saldo_acumulado || 0) >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                {formatBRL(projecao[60]?.saldo_acumulado || 0)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Projeção 90 dias
              </div>
              <div className={`text-base font-semibold ${saldoFinal >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                {formatBRL(saldoFinal)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Alerta de saldo negativo */}
        {primeiraNegativa && (
          <Alert variant="destructive">
            <AlertTriangle className="w-4 h-4" />
            <AlertTitle>Atenção: saldo projetado fica negativo</AlertTitle>
            <AlertDescription className="text-sm">
              Com base nos dados históricos e nos lançamentos pendentes, o saldo deve ficar negativo
              em aproximadamente <strong>{differenceInDays(parseISO(primeiraNegativa.data), hoje)} dias</strong>{" "}
              ({primeiraNegativa.dataLabel}). Considere revisar despesas fixas, antecipar receitas
              ou revisar o cronograma de pagamentos.
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Saldo acumulado projetado — 90 dias
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">
                Carregando projeção…
              </div>
            ) : projecao.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">
                Sem dados históricos suficientes para projetar
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={350}>
                <AreaChart data={projecao}>
                  <defs>
                    <linearGradient id="colorSaldo" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(220, 70%, 55%)" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="hsl(220, 70%, 55%)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorNeg" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(0, 72%, 55%)" stopOpacity={0.6} />
                      <stop offset="95%" stopColor="hsl(0, 72%, 55%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                  <XAxis
                    dataKey="dataLabel"
                    fontSize={10}
                    interval={Math.floor(projecao.length / 12)}
                  />
                  <YAxis tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} fontSize={11} />
                  <Tooltip formatter={(v: number) => formatBRL(v)} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <ReferenceLine y={0} stroke="hsl(0, 72%, 55%)" strokeDasharray="3 3" label="Zero" />
                  <Area
                    type="monotone"
                    dataKey="saldo_acumulado"
                    name="Saldo acumulado"
                    stroke="hsl(220, 70%, 55%)"
                    fill="url(#colorSaldo)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Alert>
          <Calendar className="w-4 h-4" />
          <AlertTitle>Como a projeção é calculada</AlertTitle>
          <AlertDescription className="text-xs space-y-1">
            <p>• <strong>Saldo inicial</strong>: soma de receitas pagas - despesas pagas até hoje (últimos 6 meses)</p>
            <p>• <strong>Despesas fixas projetadas</strong>: média mensal dos últimos 6 meses de subtipos fixa, salário, imposto e associado, distribuída uniformemente por dia</p>
            <p>• <strong>Receitas projetadas</strong>: média mensal de honorários de mensalidade dos últimos 6 meses</p>
            <p>• <strong>Lançamentos pendentes</strong>: incluídos com data_vencimento futura no dia exato</p>
            <p className="text-muted-foreground">É uma estimativa baseada em padrões históricos, não considera receitas de honorários iniciais únicos nem despesas eventuais.</p>
          </AlertDescription>
        </Alert>
      </div>
    </ModulePage>
  );
}
